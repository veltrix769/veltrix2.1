const db = require('../config/prisma');
const env = require('../config/env');
const { createMessagingProvider } = require('../integrations/messaging/MessagingProvider');
const { toCents, fromCents } = require('../utils/decimal');

async function getSettingsMap() {
  const rows = await db.prisma.setting.findMany();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

function renderTemplate(body, vars = {}) {
  let text = String(body || '');
  const replacements = {
    '{اسم_ولي_الأمر}': vars.parentName || '',
    '{المبلغ}': vars.amount || '',
    '{التاريخ}': vars.dueDate || '',
    '{اسم_التلميذ}': vars.studentName || '',
    '{رقم_القسط}': vars.installmentNumber || '',
    '{رابط_الفاتورة}': vars.invoiceUrl || '',
  };
  for (const [token, val] of Object.entries(replacements)) {
    text = text.split(token).join(String(val));
  }
  return text;
}

async function wasReminderSentToday(parentId, installmentId) {
  if (!installmentId) return false;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const existing = await db.prisma.messageLog.findFirst({
    where: {
      parentId,
      installmentId,
      status: 'SENT',
      sentAt: { gte: todayStart },
    },
  });
  return Boolean(existing);
}

async function sendMessageToParent({
  parentId,
  installmentId = null,
  channel = 'WHATSAPP',
  content,
  enforceDailyRateLimit = false,
}) {
  const parent = await db.prisma.user.findUnique({ where: { id: parentId } });
  if (!parent || !parent.phone) {
    return { skipped: true, reason: 'رقم الهاتف غير متوفر' };
  }

  if (enforceDailyRateLimit && installmentId) {
    const alreadySent = await wasReminderSentToday(parentId, installmentId);
    if (alreadySent) {
      return { skipped: true, reason: 'تم إرسال تذكير لهذا القسط اليوم مسبقاً' };
    }
  }

  const settings = await getSettingsMap();
  const providerName = settings.messaging_provider || env.messagingProvider || 'mock';
  const provider = createMessagingProvider(providerName, {
    apiUrl: settings.whatsapp_api_url || process.env.WHATSAPP_API_URL,
    apiToken: settings.whatsapp_api_token || process.env.WHATSAPP_API_TOKEN,
    accountSid: settings.twilio_account_sid || process.env.TWILIO_ACCOUNT_SID,
    authToken: settings.twilio_auth_token || process.env.TWILIO_AUTH_TOKEN,
    fromNumber: settings.twilio_from_number || process.env.TWILIO_FROM_NUMBER,
    instanceId: settings.ultramsg_instance_id || process.env.ULTRAMSG_INSTANCE_ID,
    token: settings.ultramsg_token || process.env.ULTRAMSG_TOKEN,
  });

  try {
    const result = await provider.send({ to: parent.phone, body: content, channel });
    const log = await db.prisma.messageLog.create({
      data: {
        parentId,
        installmentId,
        phone: parent.phone,
        channel,
        provider: provider.name,
        content,
        status: result.status || 'SENT',
        providerMsgId: result.providerMsgId || null,
      },
    });
    if (installmentId) {
      await db.prisma.installment.update({
        where: { id: installmentId },
        data: { lastReminderDate: new Date() },
      });
    }
    return { skipped: false, success: true, log };
  } catch (err) {
    const log = await db.prisma.messageLog.create({
      data: {
        parentId,
        installmentId,
        phone: parent.phone,
        channel,
        provider: provider.name,
        content,
        status: 'FAILED',
        errorMessage: err.message,
      },
    });
    return { skipped: false, success: false, error: err.message, log };
  }
}

async function runAutoOverdueReminders() {
  const settings = await getSettingsMap();
  const autoEnabled = settings.auto_reminder_enabled === 'true';
  if (!autoEnabled) return { ran: false, reason: 'التذكير التلقائي معطّل' };

  const graceDays = parseInt(settings.auto_reminder_days || '3', 10);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - graceDays);

  const overdueList = await db.prisma.installment.findMany({
    where: {
      status: 'OVERDUE',
      dueDate: { lte: cutoff },
    },
    include: {
      parent: true,
      student: true,
    },
  });

  const template = await db.prisma.messageTemplate.findFirst({
    where: { code: 'OVERDUE_REMINDER', isActive: true },
  });
  const defaultBody =
    template?.body ||
    'مرحباً {اسم_ولي_الأمر}، نود تذكيركم بوجود قسط مستحق للتلميذ {اسم_التلميذ} (القسط رقم {رقم_القسط}) بمبلغ {المبلغ} د.ع بتاريخ {التاريخ}. عرض الفاتورة: {رابط_الفاتورة}';

  let sentCount = 0;
  let skippedCount = 0;

  for (const inst of overdueList) {
    const remaining = fromCents(Math.max(0, toCents(inst.amount) - toCents(inst.paidAmount)));
    const content = renderTemplate(defaultBody, {
      parentName: inst.parent.fullName,
      studentName: inst.student?.fullName || '',
      installmentNumber: inst.installmentNumber,
      amount: remaining,
      dueDate: new Date(inst.dueDate).toISOString().slice(0, 10),
      invoiceUrl: `${env.frontendUrl}/parent`,
    });

    const res = await sendMessageToParent({
      parentId: inst.parentId,
      installmentId: inst.id,
      channel: template?.channel || 'WHATSAPP',
      content,
      enforceDailyRateLimit: true,
    });
    if (res.skipped) skippedCount++;
    else if (res.success) sentCount++;
  }

  return { ran: true, sentCount, skippedCount };
}

module.exports = {
  renderTemplate,
  wasReminderSentToday,
  sendMessageToParent,
  runAutoOverdueReminders,
};
