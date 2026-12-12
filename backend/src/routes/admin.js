const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { z } = require('zod');
const db = require('../config/prisma');
const env = require('../config/env');
const { authenticate, requireRoles, requirePasswordChanged } = require('../middleware/auth');
const { toCents, fromCents } = require('../utils/decimal');
const { recordAudit } = require('../utils/audit');
const {
  refreshInstallmentStatuses,
  recordPayment,
  applyDiscountAndRecalculate,
  applyFeePlan,
} = require('../services/installmentService');
const {
  previewExcelImport,
  commitExcelImport,
  generateExcelTemplate,
} = require('../services/excelService');
const {
  renderTemplate,
  sendMessageToParent,
  runAutoOverdueReminders,
} = require('../services/messagingService');
const { runAccountingSync, retrySyncLog } = require('../services/syncService');
const { runDatabaseBackup } = require('../services/backupService');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// All admin routes require authentication, changed password, and ADMIN or ACCOUNTANT role
router.use(authenticate, requirePasswordChanged, requireRoles('ADMIN', 'ACCOUNTANT'));

const adminOnly = requireRoles('ADMIN');

// ==================== DASHBOARD ====================
router.get('/dashboard', async (req, res, next) => {
  try {
    await refreshInstallmentStatuses();

    const [installments, payments, parentsCount] = await Promise.all([
      db.prisma.installment.findMany(),
      db.prisma.payment.findMany({ orderBy: { paymentDate: 'asc' } }),
      db.prisma.user.count({ where: { role: 'PARENT' } }),
    ]);

    const totalDueCents = installments.reduce((s, i) => s + toCents(i.amount), 0);
    const totalCollectedCents = installments.reduce((s, i) => s + toCents(i.paidAmount), 0);
    const totalRemainingCents = Math.max(0, totalDueCents - totalCollectedCents);

    const overdueParentIds = new Set(
      installments.filter((i) => i.status === 'OVERDUE').map((i) => i.parentId)
    );

    const statusCounts = {
      PAID: installments.filter((i) => i.status === 'PAID').length,
      PENDING: installments.filter((i) => i.status === 'PENDING').length,
      OVERDUE: installments.filter((i) => i.status === 'OVERDUE').length,
    };

    // Group payments by YYYY-MM for monthly collection chart
    const monthlyMap = {};
    for (const p of payments) {
      const d = new Date(p.paymentDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap[key] = (monthlyMap[key] || 0) + toCents(p.amount);
    }

    const monthlyCollection = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, cents]) => ({
        month,
        amount: Number(fromCents(cents)),
      }));

    res.json({
      kpis: {
        totalDue: fromCents(totalDueCents),
        totalCollected: fromCents(totalCollectedCents),
        totalRemaining: fromCents(totalRemainingCents),
        overdueParentsCount: overdueParentIds.size,
        parentsCount,
      },
      statusDistribution: [
        { name: 'مدفوع', key: 'PAID', value: statusCounts.PAID, color: '#2BB673' },
        { name: 'متبقٍ', key: 'PENDING', value: statusCounts.PENDING, color: '#F59E0B' },
        { name: 'متأخر', key: 'OVERDUE', value: statusCounts.OVERDUE, color: '#E5484D' },
      ],
      monthlyCollection,
    });
  } catch (err) {
    next(err);
  }
});

// ==================== PARENTS MANAGEMENT ====================
router.get('/parents', async (req, res, next) => {
  try {
    const { search = '', grade = '', section = '', status = '' } = req.query;

    const parents = await db.prisma.user.findMany({
      where: {
        role: 'PARENT',
        ...(search
          ? {
              OR: [
                { fullName: { contains: String(search), mode: 'insensitive' } },
                { username: { contains: String(search), mode: 'insensitive' } },
                { phone: { contains: String(search), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        phone: true,
        isActive: true,
        mustChangePassword: true,
        createdAt: true,
        parentStudents: { include: { student: true } },
        installments: true,
        discounts: true,
        parentPlans: { where: { isActive: true }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = parents
      .map((p) => {
        const students = p.parentStudents.map((ps) => ps.student);
        const totalCents = p.installments.reduce((s, i) => s + toCents(i.amount), 0);
        const paidCents = p.installments.reduce((s, i) => s + toCents(i.paidAmount), 0);
        const remainingCents = Math.max(0, totalCents - paidCents);
        const hasOverdue = p.installments.some((i) => i.status === 'OVERDUE');
        const allPaid = p.installments.length > 0 && remainingCents === 0;
        const paymentStatus = hasOverdue ? 'OVERDUE' : allPaid ? 'PAID' : 'PENDING';

        return {
          id: p.id,
          username: p.username,
          fullName: p.fullName,
          phone: p.phone,
          isActive: p.isActive,
          mustChangePassword: p.mustChangePassword,
          students,
          totalDue: fromCents(totalCents),
          totalPaid: fromCents(paidCents),
          totalRemaining: fromCents(remainingCents),
          paymentStatus,
          activePlan: p.parentPlans[0] || null,
        };
      })
      .filter((p) => {
        if (grade && !p.students.some((s) => s.grade === grade)) return false;
        if (section && !p.students.some((s) => s.section === section)) return false;
        if (status && p.paymentStatus !== status) return false;
        return true;
      });

    res.json({ parents: mapped });
  } catch (err) {
    next(err);
  }
});

router.get('/parents/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const parent = await db.prisma.user.findFirst({
      where: { id, role: 'PARENT' },
      select: {
        id: true,
        username: true,
        fullName: true,
        phone: true,
        isActive: true,
        mustChangePassword: true,
        createdAt: true,
        parentStudents: { include: { student: true } },
        installments: { include: { student: true }, orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }] },
        payments: { orderBy: { paymentDate: 'desc' } },
        discounts: { include: { addedBy: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } },
        parentPlans: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!parent) return res.status(404).json({ message: 'ولي الأمر غير موجود' });
    res.json({ parent });
  } catch (err) {
    next(err);
  }
});

const createParentSchema = z.object({
  fullName: z.string().trim().min(2),
  username: z.string().trim().min(3),
  phone: z.string().trim().optional(),
  password: z.string().min(6).optional(),
  students: z
    .array(
      z.object({
        fullName: z.string().trim().min(2),
        grade: z.string().trim().min(1),
        section: z.string().trim().min(1),
        studentCode: z.string().trim().optional(),
      })
    )
    .optional(),
});

router.post('/parents', adminOnly, async (req, res, next) => {
  try {
    const data = createParentSchema.parse(req.body);
    const tempPassword = data.password || `Floria@${Math.floor(1000 + Math.random() * 9000)}`;
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const parent = await db.prisma.user.create({
      data: {
        username: data.username,
        passwordHash,
        fullName: data.fullName,
        phone: data.phone || null,
        role: 'PARENT',
        mustChangePassword: true,
        isActive: true,
      },
    });

    if (Array.isArray(data.students)) {
      for (const st of data.students) {
        const code = st.studentCode || `STU-${parent.id}-${Math.floor(1000 + Math.random() * 9000)}`;
        const student = await db.prisma.student.create({
          data: {
            studentCode: code,
            fullName: st.fullName,
            grade: st.grade,
            section: st.section,
          },
        });
        await db.prisma.parentStudent.create({
          data: { parentId: parent.id, studentId: student.id },
        });
      }
    }

    await recordAudit({
      userId: req.user.id,
      action: 'CREATE_PARENT',
      entity: 'User',
      entityId: parent.id,
      details: { username: parent.username, fullName: parent.fullName },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: 'تم إنشاء حساب ولي الأمر بنجاح',
      parent: {
        id: parent.id,
        username: parent.username,
        fullName: parent.fullName,
        phone: parent.phone,
      },
      oneTimeCredentials: {
        username: parent.username,
        temporaryPassword: tempPassword,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/parents/:id', adminOnly, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { fullName, phone, isActive } = req.body;
    const updated = await db.prisma.user.update({
      where: { id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
      select: { id: true, username: true, fullName: true, phone: true, isActive: true },
    });

    await recordAudit({
      userId: req.user.id,
      action: 'UPDATE_PARENT',
      entity: 'User',
      entityId: id,
      details: { fullName, phone, isActive },
      ipAddress: req.ip,
    });

    res.json({ parent: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/parents/:id', adminOnly, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    await db.prisma.user.delete({ where: { id } });
    await recordAudit({
      userId: req.user.id,
      action: 'DELETE_PARENT',
      entity: 'User',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ message: 'تم حذف حساب ولي الأمر بنجاح' });
  } catch (err) {
    next(err);
  }
});

router.post('/parents/:id/reset-password', adminOnly, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const tempPassword = `Floria@${Math.floor(1000 + Math.random() * 9000)}`;
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const user = await db.prisma.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true, failedLoginAttempts: 0, lockedUntil: null },
      select: { id: true, username: true, fullName: true },
    });

    await recordAudit({
      userId: req.user.id,
      action: 'RESET_PASSWORD',
      entity: 'User',
      entityId: id,
      ipAddress: req.ip,
    });

    res.json({
      message: 'تمت إعادة تعيين كلمة السر بنجاح (تُعرض لمرة واحدة فقط)',
      oneTimeCredentials: {
        username: user.username,
        temporaryPassword: tempPassword,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ==================== PAYMENTS (ADMIN & ACCOUNTANT) ====================
const manualPaymentSchema = z.object({
  parentId: z.number().int().positive(),
  installmentId: z.number().int().positive().optional().nullable(),
  amount: z.union([z.number(), z.string()]),
  paymentDate: z.string().optional(),
  paymentMethod: z.string().optional(),
  receiptNumber: z.string().trim().optional(),
  notes: z.string().optional(),
});

router.post('/payments', async (req, res, next) => {
  try {
    const data = manualPaymentSchema.parse(req.body);
    const result = await recordPayment({
      ...data,
      source: 'MANUAL',
      recordedById: req.user.id,
      ipAddress: req.ip,
    });
    res.status(201).json({
      message: 'تم تسجيل الدفعة بنجاح',
      payment: result.payment,
    });
  } catch (err) {
    next(err);
  }
});

// ==================== EXCEL IMPORT (ADMIN & ACCOUNTANT) ====================
router.post('/excel/preview', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'يرجى إرفاق ملف Excel' });
    const importType = String(req.body.importType || '').toUpperCase();
    if (!['PARENTS', 'INSTALLMENTS', 'PAYMENTS'].includes(importType)) {
      return res.status(400).json({ message: 'نوع الاستيراد غير صالح' });
    }
    const preview = await previewExcelImport(req.file.buffer, importType);
    const { _parsedRows, ...safePreview } = preview;
    res.json(safePreview);
  } catch (err) {
    next(err);
  }
});

router.post('/excel/commit', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'يرجى إرفاق ملف Excel' });
    const importType = String(req.body.importType || '').toUpperCase();
    if (!['PARENTS', 'INSTALLMENTS', 'PAYMENTS'].includes(importType)) {
      return res.status(400).json({ message: 'نوع الاستيراد غير صالح' });
    }
    const report = await commitExcelImport(
      req.file.buffer,
      importType,
      req.file.originalname,
      req.user.id,
      req.ip
    );
    res.json(report);
  } catch (err) {
    next(err);
  }
});

router.get('/excel/template/:type', (req, res) => {
  const type = String(req.params.type || '').toUpperCase();
  if (!['PARENTS', 'INSTALLMENTS', 'PAYMENTS'].includes(type)) {
    return res.status(400).json({ message: 'نوع القالب غير صالح' });
  }
  const buffer = generateExcelTemplate(type);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="floria_${type.toLowerCase()}_template.xlsx"`);
  res.send(buffer);
});

router.get('/excel/logs', async (req, res, next) => {
  try {
    const logs = await db.prisma.importLog.findMany({
      include: { user: { select: { fullName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// ==================== FEE PLANS (ADMIN) ====================
router.get('/fee-plans', adminOnly, async (req, res, next) => {
  try {
    const plans = await db.prisma.feePlan.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

router.post('/fee-plans', adminOnly, async (req, res, next) => {
  try {
    const { name, description, planType, monthsCount, scheduleJson } = req.body;
    const plan = await db.prisma.feePlan.create({
      data: {
        name,
        description: description || null,
        planType,
        monthsCount: monthsCount ? parseInt(monthsCount, 10) : null,
        scheduleJson: scheduleJson || undefined,
        isTemplate: true,
      },
    });
    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
});

router.post('/fee-plans/apply', adminOnly, async (req, res, next) => {
  try {
    const {
      parentId,
      studentId,
      grade,
      section,
      feePlanId,
      planName,
      planType,
      totalAmount,
      startDate,
      monthsCount,
      customSchedule,
      changeNote,
    } = req.body;

    let resolvedPlan = { planName, planType, monthsCount, customSchedule };
    if (feePlanId) {
      const tpl = await db.prisma.feePlan.findUnique({ where: { id: parseInt(feePlanId, 10) } });
      if (!tpl) return res.status(404).json({ message: 'قالب الخطة غير موجود' });
      resolvedPlan = {
        planName: planName || tpl.name,
        planType: tpl.planType,
        monthsCount: monthsCount || tpl.monthsCount,
        customSchedule: customSchedule || tpl.scheduleJson || [],
      };
    }

    if (parentId) {
      const result = await applyFeePlan({
        parentId: parseInt(parentId, 10),
        studentId: studentId ? parseInt(studentId, 10) : null,
        feePlanId: feePlanId ? parseInt(feePlanId, 10) : null,
        ...resolvedPlan,
        totalAmount,
        startDate: startDate || new Date(),
        changeNote,
        actorId: req.user.id,
        ipAddress: req.ip,
      });
      return res.json({ message: 'تم تطبيق الخطة على ولي الأمر بنجاح', appliedCount: 1, plan: result });
    }

    if (grade) {
      const students = await db.prisma.student.findMany({
        where: { grade, ...(section ? { section } : {}) },
        include: { parentStudents: true },
      });
      const parentIds = new Set();
      for (const s of students) {
        for (const ps of s.parentStudents) parentIds.add(ps.parentId);
      }

      let count = 0;
      for (const pid of parentIds) {
        await applyFeePlan({
          parentId: pid,
          feePlanId: feePlanId ? parseInt(feePlanId, 10) : null,
          ...resolvedPlan,
          totalAmount,
          startDate: startDate || new Date(),
          changeNote: changeNote || `تطبيق جماعي على ${grade}`,
          actorId: req.user.id,
          ipAddress: req.ip,
        });
        count++;
      }
      return res.json({ message: `تم تطبيق الخطة على ${count} ولي أمر بنجاح`, appliedCount: count });
    }

    res.status(400).json({ message: 'يرجى تحديد ولي أمر أو صف لتطبيق الخطة' });
  } catch (err) {
    next(err);
  }
});

// ==================== DISCOUNTS (ADMIN) ====================
router.get('/discounts', adminOnly, async (req, res, next) => {
  try {
    const discounts = await db.prisma.discount.findMany({
      include: {
        parent: { select: { id: true, fullName: true, username: true } },
        student: { select: { id: true, fullName: true } },
        addedBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ discounts });
  } catch (err) {
    next(err);
  }
});

router.post('/discounts', adminOnly, async (req, res, next) => {
  try {
    const { parentId, studentId, kind, category, value, reason } = req.body;
    const discount = await applyDiscountAndRecalculate({
      parentId: parseInt(parentId, 10),
      studentId: studentId ? parseInt(studentId, 10) : null,
      kind,
      category: category || 'OTHER',
      value,
      reason,
      addedById: req.user.id,
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'تم تطبيق الخصم وإعادة احتساب الأقساط بنجاح', discount });
  } catch (err) {
    next(err);
  }
});

// ==================== MESSAGING & REMINDERS (ADMIN) ====================
router.get('/messages/templates', adminOnly, async (req, res, next) => {
  try {
    const templates = await db.prisma.messageTemplate.findMany({ orderBy: { id: 'asc' } });
    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

router.put('/messages/templates/:id', adminOnly, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, channel, body, isActive } = req.body;
    const template = await db.prisma.messageTemplate.update({
      where: { id },
      data: { name, channel, body, isActive },
    });
    res.json({ template });
  } catch (err) {
    next(err);
  }
});

router.post('/messages/send', adminOnly, async (req, res, next) => {
  try {
    const { parentId, installmentId, channel = 'WHATSAPP', content } = req.body;
    const result = await sendMessageToParent({
      parentId: parseInt(parentId, 10),
      installmentId: installmentId ? parseInt(installmentId, 10) : null,
      channel,
      content,
      enforceDailyRateLimit: Boolean(installmentId),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/messages/bulk-preview', adminOnly, async (req, res, next) => {
  try {
    const { targetType = 'OVERDUE', grade, section, templateBody } = req.body;
    const whereParent = { role: 'PARENT', isActive: true };
    const parents = await db.prisma.user.findMany({
      where: whereParent,
      include: {
        parentStudents: { include: { student: true } },
        installments: { orderBy: { dueDate: 'asc' } },
      },
    });

    const recipients = [];
    for (const p of parents) {
      if (grade && !p.parentStudents.some((ps) => ps.student.grade === grade)) continue;
      if (section && !p.parentStudents.some((ps) => ps.student.section === section)) continue;
      const overdueInst = p.installments.find((i) => i.status === 'OVERDUE');
      if (targetType === 'OVERDUE' && !overdueInst) continue;

      const targetInst = overdueInst || p.installments.find((i) => i.status !== 'PAID') || p.installments[0];
      const remaining = targetInst
        ? fromCents(Math.max(0, toCents(targetInst.amount) - toCents(targetInst.paidAmount)))
        : '0.00';

      const previewText = renderTemplate(templateBody, {
        parentName: p.fullName,
        studentName: p.parentStudents[0]?.student?.fullName || '',
        installmentNumber: targetInst?.installmentNumber || '-',
        amount: remaining,
        dueDate: targetInst ? new Date(targetInst.dueDate).toISOString().slice(0, 10) : '-',
        invoiceUrl: `${env.frontendUrl}/parent`,
      });

      recipients.push({
        parentId: p.id,
        fullName: p.fullName,
        phone: p.phone,
        installmentId: targetInst?.id || null,
        previewText,
      });
    }

    res.json({ count: recipients.length, recipients });
  } catch (err) {
    next(err);
  }
});

router.post('/messages/bulk-send', adminOnly, async (req, res, next) => {
  try {
    const { recipients = [], channel = 'WHATSAPP' } = req.body;
    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const r of recipients) {
      const result = await sendMessageToParent({
        parentId: r.parentId,
        installmentId: r.installmentId || null,
        channel,
        content: r.previewText,
        enforceDailyRateLimit: Boolean(r.installmentId),
      });
      if (result.skipped) skipped++;
      else if (result.success) sent++;
      else failed++;
    }

    res.json({ sent, skipped, failed });
  } catch (err) {
    next(err);
  }
});

router.post('/messages/auto-remind', adminOnly, async (req, res, next) => {
  try {
    const result = await runAutoOverdueReminders();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/messages/logs', adminOnly, async (req, res, next) => {
  try {
    const logs = await db.prisma.messageLog.findMany({
      include: { parent: { select: { fullName: true, username: true } } },
      orderBy: { sentAt: 'desc' },
      take: 150,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.post('/messages/resend/:logId', adminOnly, async (req, res, next) => {
  try {
    const logId = parseInt(req.params.logId, 10);
    const oldLog = await db.prisma.messageLog.findUnique({ where: { id: logId } });
    if (!oldLog) return res.status(404).json({ message: 'السجل غير موجود' });

    const result = await sendMessageToParent({
      parentId: oldLog.parentId,
      installmentId: oldLog.installmentId,
      channel: oldLog.channel,
      content: oldLog.content,
      enforceDailyRateLimit: false,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ==================== SYNC & SETTINGS & AUDIT & BACKUP (ADMIN) ====================
router.get('/sync/logs', adminOnly, async (req, res, next) => {
  try {
    const logs = await db.prisma.syncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.post('/sync/run', adminOnly, async (req, res, next) => {
  try {
    const result = await runAccountingSync(true);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/sync/retry/:id', adminOnly, async (req, res, next) => {
  try {
    const log = await retrySyncLog(parseInt(req.params.id, 10));
    res.json({ log });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', adminOnly, async (req, res, next) => {
  try {
    const rows = await db.prisma.setting.findMany();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', adminOnly, async (req, res, next) => {
  try {
    const entries = Object.entries(req.body.settings || {});
    for (const [key, value] of entries) {
      const group = key.startsWith('accounting_')
        ? 'accounting'
        : key.startsWith('whatsapp_') || key.startsWith('twilio_') || key.startsWith('ultramsg_') || key.startsWith('messaging_') || key.startsWith('auto_reminder_')
          ? 'messaging'
          : 'general';
      await db.prisma.setting.upsert({
        where: { key },
        update: { value: String(value ?? ''), group },
        create: { key, value: String(value ?? ''), group },
      });
    }

    await recordAudit({
      userId: req.user.id,
      action: 'UPDATE_SETTINGS',
      entity: 'Setting',
      details: { keys: entries.map(([k]) => k) },
      ipAddress: req.ip,
    });

    res.json({ message: 'تم حفظ الإعدادات بنجاح' });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', adminOnly, async (req, res, next) => {
  try {
    const logs = await db.prisma.auditLog.findMany({
      include: { user: { select: { fullName: true, username: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.post('/backup', adminOnly, async (req, res, next) => {
  try {
    const info = await runDatabaseBackup();
    await recordAudit({
      userId: req.user.id,
      action: 'MANUAL_BACKUP',
      entity: 'Backup',
      details: { fileName: info.fileName },
      ipAddress: req.ip,
    });
    res.json({ message: 'تم إنشاء النسخة الاحتياطية بنجاح', ...info });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
