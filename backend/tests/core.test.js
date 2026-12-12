import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const db = require('../src/config/prisma');
const { previewExcelImport } = require('../src/services/excelService');
const { recordPayment, applyDiscountAndRecalculate } = require('../src/services/installmentService');
const { renderTemplate, sendMessageToParent } = require('../src/services/messagingService');

// Lightweight in-memory Prisma mock for isolated unit/integration testing without a live Postgres server
function createMockPrisma() {
  const state = {
    users: [
      { id: 1, username: 'parent_demo', fullName: 'علي حسن', phone: '07701234567', role: 'PARENT', isActive: true },
    ],
    students: [],
    installments: [
      {
        id: 10,
        parentId: 1,
        studentId: null,
        installmentNumber: 1,
        dueDate: new Date('2026-10-01'),
        originalAmount: '1000.00',
        amount: '1000.00',
        paidAmount: '0.00',
        status: 'OVERDUE',
      },
      {
        id: 11,
        parentId: 1,
        studentId: null,
        installmentNumber: 2,
        dueDate: new Date('2027-02-01'),
        originalAmount: '1000.00',
        amount: '1000.00',
        paidAmount: '0.00',
        status: 'PENDING',
      },
    ],
    payments: [],
    discounts: [],
    messageLogs: [],
    auditLogs: [],
    settings: [{ key: 'messaging_provider', value: 'mock', group: 'messaging' }],
  };

  let nextId = 100;

  return {
    _state: state,
    user: {
      findUnique: async ({ where }) =>
        state.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null,
    },
    student: {
      findUnique: async ({ where }) => state.students.find((s) => s.studentCode === where.studentCode) || null,
    },
    installment: {
      findMany: async ({ where } = {}) =>
        state.installments.filter((i) => (!where?.parentId || i.parentId === where.parentId)),
      update: async ({ where, data }) => {
        const idx = state.installments.findIndex((i) => i.id === where.id);
        if (idx !== -1) state.installments[idx] = { ...state.installments[idx], ...data };
        return state.installments[idx];
      },
    },
    payment: {
      findUnique: async ({ where }) => {
        if (where.referenceNumber) return state.payments.find((p) => p.referenceNumber === where.referenceNumber) || null;
        if (where.receiptNumber) return state.payments.find((p) => p.receiptNumber === where.receiptNumber) || null;
        return null;
      },
      create: async ({ data }) => {
        const rec = { id: nextId++, ...data };
        state.payments.push(rec);
        return rec;
      },
    },
    discount: {
      create: async ({ data }) => {
        const rec = { id: nextId++, ...data, createdAt: new Date() };
        state.discounts.push(rec);
        return rec;
      },
    },
    messageLog: {
      findFirst: async ({ where }) =>
        state.messageLogs.find(
          (m) =>
            m.parentId === where.parentId &&
            m.installmentId === where.installmentId &&
            m.status === where.status &&
            m.sentAt >= where.sentAt.gte
        ) || null,
      create: async ({ data }) => {
        const rec = { id: nextId++, sentAt: new Date(), ...data };
        state.messageLogs.push(rec);
        return rec;
      },
    },
    auditLog: {
      create: async ({ data }) => {
        const rec = { id: nextId++, ...data };
        state.auditLogs.push(rec);
        return rec;
      },
    },
    setting: {
      findMany: async () => state.settings,
    },
  };
}

describe('Floria Parents Portal - Core Scenarios', () => {
  let mockPrisma;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    db.setPrisma(mockPrisma);
  });

  it('1. استيراد ملف إكسل خاطئ: يكتشف الصفوف المكررة والحقول الناقصة والأرقام غير الصالحة', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      { 'اسم المستخدم': 'parent_demo', 'المبلغ': -50, 'التاريخ': '2026-10-10', 'رقم الوصل': 'REC-1' },
      { 'اسم المستخدم': '', 'المبلغ': 'abc', 'التاريخ': '2026-10-10', 'رقم الوصل': '' },
      { 'اسم المستخدم': 'parent_demo', 'المبلغ': 500, 'التاريخ': '2026-10-10', 'رقم الوصل': 'REC-1' },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Payments');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const preview = await previewExcelImport(buffer, 'PAYMENTS');
    expect(preview.totalRows).toBe(3);
    expect(preview.validCount).toBe(0);
    expect(preview.errorCount).toBe(3);
    expect(preview.rows[0].errors).toContain('المبلغ غير صالح');
    expect(preview.rows[1].errors).toContain('اسم المستخدم مفقود');
    expect(preview.rows[2].errors).toContain('رقم الوصل مكرر داخل الملف');
  });

  it('2. دفعة مكررة (Idempotency): يمنع تكرار خصم نفس الدفعة عند تكرار الرقم المرجعي', async () => {
    const first = await recordPayment({
      parentId: 1,
      amount: 500,
      receiptNumber: 'FPS-001',
      referenceNumber: 'TXN-999',
      source: 'WEBHOOK',
    });
    expect(first.duplicate).toBe(false);
    expect(mockPrisma._state.installments[0].paidAmount).toBe('500.00');

    const second = await recordPayment({
      parentId: 1,
      amount: 500,
      receiptNumber: 'FPS-001',
      referenceNumber: 'TXN-999',
      source: 'WEBHOOK',
    });
    expect(second.duplicate).toBe(true);
    expect(mockPrisma._state.payments.length).toBe(1);
    expect(mockPrisma._state.installments[0].paidAmount).toBe('500.00');
  });

  it('3. خصم ثم إعادة حساب: يطبق الخصم ويعيد احتساب الأقساط المتبقية بدقة Decimal', async () => {
    const discount = await applyDiscountAndRecalculate({
      parentId: 1,
      kind: 'PERCENTAGE',
      category: 'SIBLINGS',
      value: 10, // 10% of 2000 = 200
      reason: 'خصم إخوة',
      addedById: 1,
    });

    expect(discount.appliedAmount).toBe('200.00');
    // Deducted from last installment backwards
    expect(mockPrisma._state.installments[1].amount).toBe('800.00');
    expect(mockPrisma._state.installments[0].amount).toBe('1000.00');
  });

  it('4. رسالة تذكير: يعوض المتغيرات ويمنع تكرار التذكير لنفس القسط في نفس اليوم', async () => {
    const body = renderTemplate('مرحباً {اسم_ولي_الأمر}، المبلغ {المبلغ} بتاريخ {التاريخ}', {
      parentName: 'علي حسن',
      amount: '1000.00',
      dueDate: '2026-10-01',
    });
    expect(body).toBe('مرحباً علي حسن، المبلغ 1000.00 بتاريخ 2026-10-01');

    const res1 = await sendMessageToParent({
      parentId: 1,
      installmentId: 10,
      channel: 'WHATSAPP',
      content: body,
      enforceDailyRateLimit: true,
    });
    expect(res1.success).toBe(true);

    const res2 = await sendMessageToParent({
      parentId: 1,
      installmentId: 10,
      channel: 'WHATSAPP',
      content: body,
      enforceDailyRateLimit: true,
    });
    expect(res2.skipped).toBe(true);
  });
});
