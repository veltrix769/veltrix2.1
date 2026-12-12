const db = require('../config/prisma');
const env = require('../config/env');
const { createAccountingAdapter } = require('../integrations/accounting/AccountingAdapter');
const { recordPayment } = require('./installmentService');

async function getIntegrationConfig() {
  const rows = await db.prisma.setting.findMany({ where: { group: 'accounting' } });
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    enabled: map.accounting_sync_enabled === 'true',
    adapterType: map.accounting_adapter_type || 'REST',
    apiUrl: map.accounting_api_url || env.accountingApiUrl,
    apiKey: map.accounting_api_key || env.accountingApiKey,
    sharedFilePath: map.accounting_shared_file || '',
    webhookApiKey: map.accounting_webhook_api_key || env.accountingWebhookApiKey,
    syncCron: map.accounting_sync_cron || env.accountingSyncCron,
  };
}

async function processPaymentBatch(items, source = 'SYNC') {
  let created = 0;
  let skipped = 0;
  const errors = [];

  for (const item of items) {
    try {
      const parent = await db.prisma.user.findUnique({ where: { username: item.username } });
      if (!parent) {
        errors.push(`اسم المستخدم غير موجود: ${item.username}`);
        continue;
      }

      const result = await recordPayment({
        parentId: parent.id,
        amount: item.amount,
        paymentDate: item.paymentDate || new Date(),
        paymentMethod: item.paymentMethod || 'تحويل بنكي',
        receiptNumber: item.receiptNumber,
        referenceNumber: item.referenceNumber || item.receiptNumber,
        source,
        notes: item.notes || 'مزامنة تلقائية',
      });

      if (result.duplicate) skipped++;
      else created++;
    } catch (err) {
      errors.push(`${item.username || 'unknown'}: ${err.message}`);
    }
  }

  return { created, skipped, errors, processed: items.length };
}

async function runAccountingSync(force = false) {
  const config = await getIntegrationConfig();
  if (!force && !config.enabled) {
    return { skipped: true, reason: 'المزامنة الدورية معطّلة' };
  }

  if (config.adapterType === 'REST' && !config.apiUrl) {
    const log = await db.prisma.syncLog.create({
      data: {
        source: 'SCHEDULED_SYNC',
        status: 'FAILED',
        errorMessage: 'لم يتم ضبط رابط API النظام المحاسبي',
      },
    });
    return { success: false, log };
  }

  try {
    const adapter = createAccountingAdapter(config.adapterType, config);
    const lastSuccess = await db.prisma.syncLog.findFirst({
      where: { status: 'SUCCESS' },
      orderBy: { createdAt: 'desc' },
    });

    const items = await adapter.fetchNewPayments(lastSuccess?.createdAt);
    const stats = await processPaymentBatch(items, 'SCHEDULED_SYNC');

    const log = await db.prisma.syncLog.create({
      data: {
        source: 'SCHEDULED_SYNC',
        status: stats.errors.length > 0 && stats.created === 0 ? 'FAILED' : 'SUCCESS',
        recordsProcessed: stats.processed,
        recordsCreated: stats.created,
        recordsSkipped: stats.skipped,
        errorMessage: stats.errors.length > 0 ? stats.errors.join(' | ') : null,
        payloadJson: items,
      },
    });

    return { success: log.status === 'SUCCESS', log };
  } catch (err) {
    const log = await db.prisma.syncLog.create({
      data: {
        source: 'SCHEDULED_SYNC',
        status: 'FAILED',
        errorMessage: err.message,
      },
    });
    return { success: false, log };
  }
}

async function retrySyncLog(syncLogId) {
  const existing = await db.prisma.syncLog.findUnique({ where: { id: syncLogId } });
  if (!existing) {
    const err = new Error('سجل المزامنة غير موجود');
    err.statusCode = 404;
    throw err;
  }

  if (Array.isArray(existing.payloadJson) && existing.payloadJson.length > 0) {
    const stats = await processPaymentBatch(existing.payloadJson, 'RETRY_SYNC');
    return db.prisma.syncLog.create({
      data: {
        source: 'RETRY_SYNC',
        status: stats.errors.length > 0 && stats.created === 0 ? 'FAILED' : 'SUCCESS',
        recordsProcessed: stats.processed,
        recordsCreated: stats.created,
        recordsSkipped: stats.skipped,
        errorMessage: stats.errors.length > 0 ? stats.errors.join(' | ') : null,
        payloadJson: existing.payloadJson,
      },
    });
  }

  const result = await runAccountingSync(true);
  return result.log;
}

module.exports = {
  getIntegrationConfig,
  processPaymentBatch,
  runAccountingSync,
  retrySyncLog,
};
