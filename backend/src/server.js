const cron = require('node-cron');
const app = require('./app');
const env = require('./config/env');
const { runAccountingSync } = require('./services/syncService');
const { runAutoOverdueReminders } = require('./services/messagingService');
const { runDatabaseBackup } = require('./services/backupService');

function startCronJobs() {
  // Scheduled accounting sync
  if (cron.validate(env.accountingSyncCron)) {
    cron.schedule(env.accountingSyncCron, async () => {
      try {
        await runAccountingSync(false);
      } catch (err) {
        console.error('Scheduled accounting sync error:', err.message);
      }
    });
  }

  // Daily overdue reminder check at 9:00 AM
  cron.schedule('0 9 * * *', async () => {
    try {
      await runAutoOverdueReminders();
    } catch (err) {
      console.error('Auto reminder job error:', err.message);
    }
  });

  // Automated database backup
  if (cron.validate(env.backupCron)) {
    cron.schedule(env.backupCron, async () => {
      try {
        await runDatabaseBackup();
      } catch (err) {
        console.error('Automated backup error:', err.message);
      }
    });
  }
}

app.listen(env.port, () => {
  console.log(`Floria Parents Portal API running on port ${env.port}`);
  startCronJobs();
});
