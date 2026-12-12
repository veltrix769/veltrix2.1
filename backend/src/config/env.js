require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'floria-dev-secret-change-in-production-min-32',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  loginMaxAttempts: parseInt(process.env.LOGIN_MAX_ATTEMPTS || '5', 10),
  loginLockMinutes: parseInt(process.env.LOGIN_LOCK_MINUTES || '15', 10),
  accountingWebhookApiKey: process.env.ACCOUNTING_WEBHOOK_API_KEY || 'floria-accounting-webhook-secret-key',
  accountingApiUrl: process.env.ACCOUNTING_API_URL || '',
  accountingApiKey: process.env.ACCOUNTING_API_KEY || '',
  accountingSyncCron: process.env.ACCOUNTING_SYNC_CRON || '0 */6 * * *',
  messagingProvider: process.env.MESSAGING_PROVIDER || 'mock',
  backupCron: process.env.BACKUP_CRON || '0 2 * * *',
  backupDir: process.env.BACKUP_DIR || './backups',
};
