const express = require('express');
const { z } = require('zod');
const db = require('../config/prisma');
const { recordPayment } = require('../services/installmentService');
const { getIntegrationConfig } = require('../services/syncService');

const router = express.Router();

const webhookPaymentSchema = z.object({
  username: z.string().trim().min(1, 'اسم المستخدم مطلوب'),
  amount: z.union([z.number(), z.string()]),
  paymentDate: z.string().optional(),
  paymentMethod: z.string().optional(),
  receiptNumber: z.string().trim().min(1).optional(),
  referenceNumber: z.string().trim().min(1, 'الرقم المرجعي مطلوب لمنع التكرار'),
  notes: z.string().optional(),
});

router.post('/payments', async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    const config = await getIntegrationConfig();

    if (!apiKey || apiKey !== config.webhookApiKey) {
      return res.status(401).json({ message: 'مفتاح API غير صالح أو مفقود' });
    }

    const data = webhookPaymentSchema.parse(req.body);
    const parent = await db.prisma.user.findUnique({
      where: { username: data.username },
    });

    if (!parent) {
      await db.prisma.syncLog.create({
        data: {
          source: 'WEBHOOK',
          status: 'FAILED',
          recordsProcessed: 1,
          errorMessage: `ولي الأمر غير موجود: ${data.username}`,
          payloadJson: data,
        },
      });
      return res.status(404).json({ message: `ولي الأمر غير موجود: ${data.username}` });
    }

    const result = await recordPayment({
      parentId: parent.id,
      amount: data.amount,
      paymentDate: data.paymentDate || new Date(),
      paymentMethod: data.paymentMethod || 'بوابة الدفع / النظام المحاسبي',
      receiptNumber: data.receiptNumber,
      referenceNumber: data.referenceNumber,
      source: 'WEBHOOK',
      notes: data.notes || 'دفعة مستلمة عبر Webhook',
      ipAddress: req.ip,
    });

    await db.prisma.syncLog.create({
      data: {
        source: 'WEBHOOK',
        status: 'SUCCESS',
        recordsProcessed: 1,
        recordsCreated: result.duplicate ? 0 : 1,
        recordsSkipped: result.duplicate ? 1 : 0,
        payloadJson: data,
      },
    });

    res.status(result.duplicate ? 200 : 201).json({
      duplicate: result.duplicate,
      message: result.duplicate
        ? 'تم تجاهل الدفعة لأنها مسجلة مسبقاً (Idempotent)'
        : 'تم تسجيل الدفعة وخصمها من الرصيد بنجاح',
      payment: result.payment,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
