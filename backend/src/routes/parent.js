const express = require('express');
const db = require('../config/prisma');
const { authenticate, requireRoles, requirePasswordChanged } = require('../middleware/auth');
const { refreshInstallmentStatuses } = require('../services/installmentService');
const { toCents, fromCents } = require('../utils/decimal');

const router = express.Router();

router.use(authenticate, requireRoles('PARENT'), requirePasswordChanged);

router.get('/dashboard', async (req, res, next) => {
  try {
    const parentId = req.user.id;
    await refreshInstallmentStatuses(parentId);

    const [links, installments, payments, discounts, activePlans] = await Promise.all([
      db.prisma.parentStudent.findMany({
        where: { parentId },
        include: { student: true },
      }),
      db.prisma.installment.findMany({
        where: { parentId },
        include: { student: { select: { id: true, fullName: true, grade: true, section: true, studentCode: true } } },
        orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
      }),
      db.prisma.payment.findMany({
        where: { parentId },
        orderBy: { paymentDate: 'desc' },
      }),
      db.prisma.discount.findMany({
        where: { parentId },
        orderBy: { createdAt: 'desc' },
      }),
      db.prisma.parentPlan.findMany({
        where: { parentId, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalAfterDiscountCents = installments.reduce((s, i) => s + toCents(i.amount), 0);
    const totalPaidCents = installments.reduce((s, i) => s + toCents(i.paidAmount), 0);
    const totalRemainingCents = Math.max(0, totalAfterDiscountCents - totalPaidCents);
    const totalDiscountCents = discounts.reduce((s, d) => s + toCents(d.appliedAmount), 0);
    const overdueInstallments = installments.filter((i) => i.status === 'OVERDUE');

    const progressPercent =
      totalAfterDiscountCents > 0
        ? Math.min(100, Math.round((totalPaidCents / totalAfterDiscountCents) * 100))
        : 0;

    // Group installments by student for multi-child families
    const children = links.map(({ student }) => {
      const childInst = installments.filter((i) => i.studentId === student.id);
      const childTotalCents = childInst.reduce((s, i) => s + toCents(i.amount), 0);
      const childPaidCents = childInst.reduce((s, i) => s + toCents(i.paidAmount), 0);
      return {
        id: student.id,
        studentCode: student.studentCode,
        fullName: student.fullName,
        grade: student.grade,
        section: student.section,
        totalFees: fromCents(childTotalCents),
        paidAmount: fromCents(childPaidCents),
        remainingAmount: fromCents(Math.max(0, childTotalCents - childPaidCents)),
        installments: childInst,
      };
    });

    res.json({
      parent: {
        id: req.user.id,
        fullName: req.user.fullName,
        username: req.user.username,
        phone: req.user.phone,
      },
      summary: {
        totalAfterDiscount: fromCents(totalAfterDiscountCents),
        totalPaid: fromCents(totalPaidCents),
        totalRemaining: fromCents(totalRemainingCents),
        totalDiscount: fromCents(totalDiscountCents),
        progressPercent,
        hasOverdue: overdueInstallments.length > 0,
        overdueCount: overdueInstallments.length,
        overdueAmount: fromCents(
          overdueInstallments.reduce((s, i) => s + Math.max(0, toCents(i.amount) - toCents(i.paidAmount)), 0)
        ),
      },
      children,
      installments,
      payments,
      discounts,
      activePlans,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/receipt/:paymentId', async (req, res, next) => {
  try {
    const paymentId = parseInt(req.params.paymentId, 10);
    const payment = await db.prisma.payment.findFirst({
      where: { id: paymentId, parentId: req.user.id },
      include: {
        installment: {
          include: { student: true },
        },
      },
    });

    if (!payment) {
      return res.status(404).json({ message: 'الوصل غير موجود' });
    }

    const students = await db.prisma.parentStudent.findMany({
      where: { parentId: req.user.id },
      include: { student: true },
    });

    res.json({
      schoolName: 'مدارس فلوريا الأهلية – Floria Private Schools',
      parent: {
        fullName: req.user.fullName,
        username: req.user.username,
        phone: req.user.phone,
      },
      students: students.map((s) => s.student),
      payment,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
