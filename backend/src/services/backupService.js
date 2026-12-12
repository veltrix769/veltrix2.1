const fs = require('fs');
const path = require('path');
const db = require('../config/prisma');
const env = require('../config/env');

async function runDatabaseBackup() {
  const dir = path.resolve(env.backupDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const [users, students, parentStudents, feePlans, parentPlans, installments, payments, discounts, settings] =
    await Promise.all([
      db.prisma.user.findMany({
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      }),
      db.prisma.student.findMany(),
      db.prisma.parentStudent.findMany(),
      db.prisma.feePlan.findMany(),
      db.prisma.parentPlan.findMany(),
      db.prisma.installment.findMany(),
      db.prisma.payment.findMany(),
      db.prisma.discount.findMany(),
      db.prisma.setting.findMany(),
    ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    school: 'Floria Private Schools',
    data: { users, students, parentStudents, feePlans, parentPlans, installments, payments, discounts, settings },
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(dir, `floria-backup-${stamp}.json`);
  fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), 'utf8');
  return { filePath, fileName: path.basename(filePath), exportedAt: snapshot.exportedAt };
}

module.exports = { runDatabaseBackup };
