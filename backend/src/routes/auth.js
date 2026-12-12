const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/prisma');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');

const router = express.Router();

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'تم تجاوز عدد محاولات تسجيل الدخول المسموحة، يرجى المحاولة لاحقاً' },
});

const loginSchema = z.object({
  username: z.string().trim().min(2, 'اسم المستخدم مطلوب'),
  password: z.string().min(1, 'كلمة السر مطلوبة'),
});

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const user = await db.prisma.user.findUnique({ where: { username } });

    if (!user) {
      return res.status(401).json({ message: 'اسم المستخدم أو كلمة السر غير صحيحة' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'تم تعطيل هذا الحساب، يرجى مراجعة إدارة المدرسة' });
    }

    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      const minsLeft = Math.ceil((new Date(user.lockedUntil) - new Date()) / 60000);
      return res.status(423).json({
        message: `تم قفل الحساب مؤقتاً بسبب محاولات دخول متكررة خاطئة. حاول بعد ${minsLeft} دقيقة`,
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      const attempts = user.failedLoginAttempts + 1;
      const shouldLock = attempts >= env.loginMaxAttempts;
      await db.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : attempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + env.loginLockMinutes * 60 * 1000)
            : null,
        },
      });
      return res.status(401).json({
        message: shouldLock
          ? `تم قفل الحساب لمدة ${env.loginLockMinutes} دقيقة بسبب تكرار كلمة السر الخاطئة`
          : 'اسم المستخدم أو كلمة السر غير صحيحة',
      });
    }

    await db.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    await recordAudit({
      userId: user.id,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (err) {
    next(err);
  }
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'كلمة السر الحالية مطلوبة'),
  newPassword: z.string().min(6, 'كلمة السر الجديدة يجب أن تكون 6 أحرف على الأقل'),
});

router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await db.prisma.user.findUnique({ where: { id: req.user.id } });

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(400).json({ message: 'كلمة السر الحالية غير صحيحة' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'يجب أن تختلف كلمة السر الجديدة عن الحالية' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
      },
    });

    await recordAudit({
      userId: user.id,
      action: 'CHANGE_PASSWORD',
      entity: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({ message: 'تم تغيير كلمة السر بنجاح', mustChangePassword: false });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
