const db = require('../config/prisma');
const { toCents, fromCents, splitAmount } = require('../utils/decimal');
const { recordAudit } = require('../utils/audit');

function generateReceiptNumber() {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `FPS-${y}${m}${d}-${rand}`;
}

/**
 * Computes installment status from amounts and due date.
 */
function computeStatus(amount, paidAmount, dueDate, now = new Date()) {
  const amtCents = toCents(amount);
  const paidCents = toCents(paidAmount);
  if (amtCents > 0 && paidCents >= amtCents) {
    return 'PAID';
  }
  const due = new Date(dueDate);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (due < todayStart) {
    return 'OVERDUE';
  }
  return 'PENDING';
}

/**
 * Refreshes statuses for all installments of a parent (or all parents if omitted).
 */
async function refreshInstallmentStatuses(parentId = null) {
  const where = parentId ? { parentId } : {};
  const installments = await db.prisma.installment.findMany({ where });
  const now = new Date();

  for (const inst of installments) {
    const nextStatus = computeStatus(inst.amount, inst.paidAmount, inst.dueDate, now);
    if (nextStatus !== inst.status) {
      await db.prisma.installment.update({
        where: { id: inst.id },
        data: { status: nextStatus },
      });
    }
  }
}

/**
 * Applies a payment to a parent's account with idempotency support.
 * Allocates payment across unpaid installments in chronological order.
 */
async function recordPayment({
  parentId,
  installmentId = null,
  amount,
  paymentDate = new Date(),
  paymentMethod = 'نقدي',
  receiptNumber = null,
  referenceNumber = null,
  source = 'MANUAL',
  notes = null,
  recordedById = null,
  ipAddress = null,
}) {
  const payCents = toCents(amount);
  if (payCents <= 0) {
    const err = new Error('مبلغ الدفعة يجب أن يكون أكبر من صفر');
    err.statusCode = 400;
    throw err;
  }

  // Idempotency check
  if (referenceNumber) {
    const existing = await db.prisma.payment.findUnique({
      where: { referenceNumber: String(referenceNumber) },
    });
    if (existing) {
      return { duplicate: true, payment: existing };
    }
  }

  const finalReceipt = receiptNumber || generateReceiptNumber();

  // Check duplicate receiptNumber
  const existingReceipt = await db.prisma.payment.findUnique({
    where: { receiptNumber: finalReceipt },
  });
  if (existingReceipt) {
    if (referenceNumber) {
      return { duplicate: true, payment: existingReceipt };
    }
    const err = new Error(`رقم الوصل ${finalReceipt} مستخدم مسبقاً`);
    err.statusCode = 409;
    throw err;
  }

  const installments = await db.prisma.installment.findMany({
    where: { parentId },
    orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
  });

  // Sort so targeted installmentId comes first if provided
  const ordered = [...installments].sort((a, b) => {
    if (installmentId && a.id === installmentId) return -1;
    if (installmentId && b.id === installmentId) return 1;
    return 0;
  });

  let remainingToAllocate = payCents;
  let primaryInstallmentId = installmentId;

  for (const inst of ordered) {
    if (remainingToAllocate <= 0) break;
    const instTotal = toCents(inst.amount);
    const instPaid = toCents(inst.paidAmount);
    const instRemaining = Math.max(0, instTotal - instPaid);
    if (instRemaining <= 0) continue;

    const alloc = Math.min(remainingToAllocate, instRemaining);
    const newPaidCents = instPaid + alloc;
    const newStatus = computeStatus(instTotal / 100, newPaidCents / 100, inst.dueDate);

    await db.prisma.installment.update({
      where: { id: inst.id },
      data: {
        paidAmount: fromCents(newPaidCents),
        status: newStatus,
      },
    });

    if (!primaryInstallmentId) {
      primaryInstallmentId = inst.id;
    }
    remainingToAllocate -= alloc;
  }

  const payment = await db.prisma.payment.create({
    data: {
      parentId,
      installmentId: primaryInstallmentId || null,
      amount: fromCents(payCents),
      paymentDate: new Date(paymentDate),
      paymentMethod,
      receiptNumber: finalReceipt,
      referenceNumber: referenceNumber ? String(referenceNumber) : null,
      source,
      notes,
      recordedById,
    },
  });

  await recordAudit({
    userId: recordedById,
    action: 'RECORD_PAYMENT',
    entity: 'Payment',
    entityId: payment.id,
    details: { parentId, amount: fromCents(payCents), receiptNumber: finalReceipt, source },
    ipAddress,
  });

  return { duplicate: false, payment };
}

/**
 * Applies a discount and automatically recalculates unpaid installments.
 */
async function applyDiscountAndRecalculate({
  parentId,
  studentId = null,
  kind,
  category = 'OTHER',
  value,
  reason = null,
  addedById = null,
  ipAddress = null,
}) {
  const installments = await db.prisma.installment.findMany({
    where: {
      parentId,
      ...(studentId ? { studentId } : {}),
    },
    orderBy: [{ installmentNumber: 'asc' }],
  });

  const totalCurrentCents = installments.reduce((sum, i) => sum + toCents(i.amount), 0);
  const totalPaidCents = installments.reduce((sum, i) => sum + toCents(i.paidAmount), 0);
  const remainingDueCents = Math.max(0, totalCurrentCents - totalPaidCents);

  if (remainingDueCents <= 0 && totalCurrentCents <= 0) {
    const err = new Error('لا توجد أقساط مسجلة لهذا الحساب لتطبيق الخصم عليها');
    err.statusCode = 400;
    throw err;
  }

  let discountCents = 0;
  if (kind === 'PERCENTAGE') {
    const pct = Number(value);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      const err = new Error('نسبة الخصم يجب أن تكون بين 1 و 100');
      err.statusCode = 400;
      throw err;
    }
    discountCents = Math.round((totalCurrentCents * pct) / 100);
  } else {
    discountCents = toCents(value);
    if (discountCents <= 0) {
      const err = new Error('قيمة الخصم يجب أن تكون أكبر من صفر');
      err.statusCode = 400;
      throw err;
    }
  }

  // Cap discount to remaining unpaid balance so paid amounts aren't negative
  const appliedCents = Math.min(discountCents, remainingDueCents);

  const discount = await db.prisma.discount.create({
    data: {
      parentId,
      studentId,
      kind,
      category,
      value: fromCents(kind === 'PERCENTAGE' ? toCents(value) : discountCents),
      appliedAmount: fromCents(appliedCents),
      reason,
      addedById,
    },
  });

  // Deduct appliedCents from unpaid installments (starting from last installment backwards)
  let toDeduct = appliedCents;
  const reversed = [...installments].reverse();
  for (const inst of reversed) {
    if (toDeduct <= 0) break;
    const instAmt = toCents(inst.amount);
    const instPaid = toCents(inst.paidAmount);
    const reducible = Math.max(0, instAmt - instPaid);
    if (reducible <= 0) continue;

    const cut = Math.min(toDeduct, reducible);
    const newAmtCents = instAmt - cut;
    const newStatus = computeStatus(newAmtCents / 100, instPaid / 100, inst.dueDate);

    await db.prisma.installment.update({
      where: { id: inst.id },
      data: {
        amount: fromCents(newAmtCents),
        status: newStatus,
      },
    });
    toDeduct -= cut;
  }

  await recordAudit({
    userId: addedById,
    action: 'APPLY_DISCOUNT',
    entity: 'Discount',
    entityId: discount.id,
    details: {
      parentId,
      studentId,
      kind,
      category,
      appliedAmount: fromCents(appliedCents),
      reason,
    },
    ipAddress,
  });

  return discount;
}

/**
 * Applies a fee plan (MONTHLY, CUSTOM_INSTALLMENTS, FULL_PAYMENT) to a parent,
 * preserving previous plan history and generating installments.
 */
async function applyFeePlan({
  parentId,
  studentId = null,
  feePlanId = null,
  planName,
  planType,
  totalAmount,
  startDate = new Date(),
  monthsCount = 1,
  customSchedule = [],
  changeNote = null,
  actorId = null,
  ipAddress = null,
}) {
  const totalCents = toCents(totalAmount);
  if (totalCents <= 0) {
    const err = new Error('إجمالي المبلغ يجب أن يكون أكبر من صفر');
    err.statusCode = 400;
    throw err;
  }

  // Deactivate previous active plans for this parent (and student if scoped)
  await db.prisma.parentPlan.updateMany({
    where: {
      parentId,
      ...(studentId ? { studentId } : {}),
      isActive: true,
    },
    data: { isActive: false },
  });

  const parentPlan = await db.prisma.parentPlan.create({
    data: {
      parentId,
      studentId,
      feePlanId,
      planName,
      planType,
      totalAmount: fromCents(totalCents),
      startDate: new Date(startDate),
      monthsCount: planType === 'MONTHLY' ? monthsCount : null,
      isActive: true,
      changeNote,
    },
  });

  // Remove unpaid installments for this scope before regenerating
  // Keep already PAID or partially paid installments' paid amount accounted for
  const existingInstallments = await db.prisma.installment.findMany({
    where: {
      parentId,
      ...(studentId ? { studentId } : {}),
    },
  });

  const alreadyPaidCents = existingInstallments.reduce((s, i) => s + toCents(i.paidAmount), 0);
  const netToScheduleCents = Math.max(0, totalCents - alreadyPaidCents);

  // Delete unpaid installments; if any had payments, mark them settled at paidAmount
  for (const inst of existingInstallments) {
    if (toCents(inst.paidAmount) === 0) {
      await db.prisma.installment.delete({ where: { id: inst.id } });
    } else {
      await db.prisma.installment.update({
        where: { id: inst.id },
        data: { amount: inst.paidAmount, status: 'PAID' },
      });
    }
  }

  const startOffset = existingInstallments.filter((i) => toCents(i.paidAmount) > 0).length;
  const start = new Date(startDate);
  const itemsToCreate = [];

  if (netToScheduleCents > 0) {
    if (planType === 'FULL_PAYMENT') {
      itemsToCreate.push({
        installmentNumber: startOffset + 1,
        dueDate: start,
        amount: fromCents(netToScheduleCents),
      });
    } else if (planType === 'MONTHLY') {
      const count = Math.max(1, parseInt(monthsCount || 1, 10));
      const parts = splitAmount(fromCents(netToScheduleCents), count);
      for (let i = 0; i < count; i++) {
        const due = new Date(start);
        due.setMonth(due.getMonth() + i);
        itemsToCreate.push({
          installmentNumber: startOffset + i + 1,
          dueDate: due,
          amount: parts[i],
        });
      }
    } else if (planType === 'CUSTOM_INSTALLMENTS') {
      if (!Array.isArray(customSchedule) || customSchedule.length === 0) {
        const err = new Error('يرجى تحديد جدول الدفعات المخصصة');
        err.statusCode = 400;
        throw err;
      }
      customSchedule.forEach((item, idx) => {
        itemsToCreate.push({
          installmentNumber: startOffset + idx + 1,
          dueDate: new Date(item.dueDate),
          amount: fromCents(toCents(item.amount)),
        });
      });
    }
  }

  const now = new Date();
  for (const item of itemsToCreate) {
    await db.prisma.installment.create({
      data: {
        parentId,
        studentId,
        installmentNumber: item.installmentNumber,
        dueDate: item.dueDate,
        originalAmount: item.amount,
        amount: item.amount,
        paidAmount: '0.00',
        status: computeStatus(item.amount, 0, item.dueDate, now),
      },
    });
  }

  await recordAudit({
    userId: actorId,
    action: 'APPLY_FEE_PLAN',
    entity: 'ParentPlan',
    entityId: parentPlan.id,
    details: { parentId, studentId, planName, planType, totalAmount: fromCents(totalCents), changeNote },
    ipAddress,
  });

  return parentPlan;
}

module.exports = {
  generateReceiptNumber,
  computeStatus,
  refreshInstallmentStatuses,
  recordPayment,
  applyDiscountAndRecalculate,
  applyFeePlan,
};
