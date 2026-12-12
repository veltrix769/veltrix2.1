const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Floria Private Schools database...');

  const adminPass = await bcrypt.hash('Admin@1234', 10);
  const accountantPass = await bcrypt.hash('Account@1234', 10);
  const parentPass = await bcrypt.hash('Parent@1234', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      passwordHash: adminPass,
      fullName: 'إدارة مدارس فلوريا الأهلية',
      phone: '07700000001',
      role: 'ADMIN',
      mustChangePassword: false,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { username: 'accountant' },
    update: {},
    create: {
      username: 'accountant',
      passwordHash: accountantPass,
      fullName: 'المحاسب المالي',
      phone: '07700000002',
      role: 'ACCOUNTANT',
      mustChangePassword: false,
      isActive: true,
    },
  });

  const parent1 = await prisma.user.upsert({
    where: { username: 'parent_demo' },
    update: {},
    create: {
      username: 'parent_demo',
      passwordHash: parentPass,
      fullName: 'علي حسن كاظم',
      phone: '07701234567',
      role: 'PARENT',
      mustChangePassword: false, // false so demo login goes straight to dashboard; new parents default to true
      isActive: true,
    },
  });

  const parent2 = await prisma.user.upsert({
    where: { username: 'parent_overdue' },
    update: {},
    create: {
      username: 'parent_overdue',
      passwordHash: parentPass,
      fullName: 'سارة محمد جاسم',
      phone: '07709876543',
      role: 'PARENT',
      mustChangePassword: true,
      isActive: true,
    },
  });

  // Students
  const s1 = await prisma.student.upsert({
    where: { studentCode: 'FPS-2026-001' },
    update: {},
    create: {
      studentCode: 'FPS-2026-001',
      fullName: 'زينب علي حسن',
      grade: 'الخامس الابتدائي',
      section: 'أ',
      baseFee: '2000000.00',
    },
  });

  const s2 = await prisma.student.upsert({
    where: { studentCode: 'FPS-2026-002' },
    update: {},
    create: {
      studentCode: 'FPS-2026-002',
      fullName: 'مصطفى علي حسن',
      grade: 'الثاني الابتدائي',
      section: 'ب',
      baseFee: '1800000.00',
    },
  });

  const s3 = await prisma.student.upsert({
    where: { studentCode: 'FPS-2026-003' },
    update: {},
    create: {
      studentCode: 'FPS-2026-003',
      fullName: 'يوسف سارة محمد',
      grade: 'الأول المتوسط',
      section: 'أ',
      baseFee: '2500000.00',
    },
  });

  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent1.id, studentId: s1.id } },
    update: {},
    create: { parentId: parent1.id, studentId: s1.id },
  });
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent1.id, studentId: s2.id } },
    update: {},
    create: { parentId: parent1.id, studentId: s2.id },
  });
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent2.id, studentId: s3.id } },
    update: {},
    create: { parentId: parent2.id, studentId: s3.id },
  });

  // Fee Plan Templates
  const existingPlans = await prisma.feePlan.count();
  if (existingPlans === 0) {
    await prisma.feePlan.createMany({
      data: [
        {
          name: 'خطة 10 أشهر',
          description: 'توزيع القسط السنوي على 10 دفعات شهرية متساوية',
          planType: 'MONTHLY',
          monthsCount: 10,
          isTemplate: true,
        },
        {
          name: 'خطة 3 دفعات',
          description: 'توزيع القسط على 3 دفعات خلال العام الدراسي',
          planType: 'CUSTOM_INSTALLMENTS',
          monthsCount: 3,
          scheduleJson: [
            { dueDate: '2026-10-01', amount: 1000000 },
            { dueDate: '2027-01-01', amount: 750000 },
            { dueDate: '2027-04-01', amount: 750000 },
          ],
          isTemplate: true,
        },
        {
          name: 'الدفع الكامل',
          description: 'دفعة واحدة عند التسجيل',
          planType: 'FULL_PAYMENT',
          monthsCount: 1,
          isTemplate: true,
        },
      ],
    });
  }

  // Installments & Payments for parent1 if empty
  const p1InstCount = await prisma.installment.count({ where: { parentId: parent1.id } });
  if (p1InstCount === 0) {
    const inst1 = await prisma.installment.create({
      data: {
        parentId: parent1.id,
        studentId: s1.id,
        installmentNumber: 1,
        dueDate: new Date('2026-10-01'),
        originalAmount: '1000000.00',
        amount: '1000000.00',
        paidAmount: '1000000.00',
        status: 'PAID',
      },
    });

    await prisma.installment.create({
      data: {
        parentId: parent1.id,
        studentId: s1.id,
        installmentNumber: 2,
        dueDate: new Date('2026-11-15'),
        originalAmount: '1000000.00',
        amount: '800000.00', // after 200k sibling discount
        paidAmount: '0.00',
        status: 'OVERDUE',
      },
    });

    await prisma.installment.create({
      data: {
        parentId: parent1.id,
        studentId: s2.id,
        installmentNumber: 1,
        dueDate: new Date('2027-02-01'),
        originalAmount: '900000.00',
        amount: '900000.00',
        paidAmount: '450000.00',
        status: 'PENDING',
      },
    });

    await prisma.payment.create({
      data: {
        parentId: parent1.id,
        installmentId: inst1.id,
        amount: '1000000.00',
        paymentDate: new Date('2026-10-02'),
        paymentMethod: 'نقدي',
        receiptNumber: 'FPS-261002-10001',
        referenceNumber: 'SEED-PAY-001',
        source: 'MANUAL',
        recordedById: admin.id,
      },
    });

    await prisma.payment.create({
      data: {
        parentId: parent1.id,
        amount: '450000.00',
        paymentDate: new Date('2026-11-05'),
        paymentMethod: 'زين كاش',
        receiptNumber: 'FPS-261105-10002',
        referenceNumber: 'SEED-PAY-002',
        source: 'MANUAL',
        recordedById: admin.id,
      },
    });

    await prisma.discount.create({
      data: {
        parentId: parent1.id,
        studentId: s1.id,
        kind: 'FIXED',
        category: 'SIBLINGS',
        value: '200000.00',
        appliedAmount: '200000.00',
        reason: 'خصم إخوة للتلميذة زينب',
        addedById: admin.id,
      },
    });
  }

  // Message Templates
  await prisma.messageTemplate.upsert({
    where: { code: 'OVERDUE_REMINDER' },
    update: {},
    create: {
      code: 'OVERDUE_REMINDER',
      name: 'تذكير بقسط متأخر',
      channel: 'WHATSAPP',
      body: 'السيد/ة {اسم_ولي_الأمر} المحترم، تود إدارة مدارس فلوريا الأهلية تذكيركم بوجود قسط مستحق للتلميذ/ة {اسم_التلميذ} (القسط رقم {رقم_القسط}) بمبلغ {المبلغ} د.ع المستحق بتاريخ {التاريخ}. يمكنكم مراجعة البوابة وعرض الفاتورة: {رابط_الفاتورة}',
      isActive: true,
    },
  });

  await prisma.messageTemplate.upsert({
    where: { code: 'PAYMENT_RECEIPT' },
    update: {},
    create: {
      code: 'PAYMENT_RECEIPT',
      name: 'إشعار استلام دفعة',
      channel: 'WHATSAPP',
      body: 'شكراً لكم {اسم_ولي_الأمر}، تم استلام دفعة بمبلغ {المبلغ} د.ع بتاريخ {التاريخ} لحساب التلميذ/ة {اسم_التلميذ}. مدارس فلوريا الأهلية.',
      isActive: true,
    },
  });

  // Default Settings
  const defaultSettings = [
    { key: 'currency', value: 'IQD', group: 'general' },
    { key: 'messaging_provider', value: 'mock', group: 'messaging' },
    { key: 'auto_reminder_enabled', value: 'false', group: 'messaging' },
    { key: 'auto_reminder_days', value: '3', group: 'messaging' },
    { key: 'accounting_sync_enabled', value: 'false', group: 'accounting' },
    { key: 'accounting_adapter_type', value: 'REST', group: 'accounting' },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
