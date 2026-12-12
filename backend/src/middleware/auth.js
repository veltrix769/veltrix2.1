const jwt = require('jsonwebtoken');
const env = require('../config/env');
const db = require('../config/prisma');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'يرجى تسجيل الدخول للمتابعة' });
    }

    const token = authHeader.slice(7).trim();
    const payload = jwt.verify(token, env.jwtSecret);

    const user = await db.prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        phone: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'الحساب غير موجود أو معطّل' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'انتهت صلاحية الجلسة أو الرمز غير صالح' });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'ليس لديك صلاحية للوصول إلى هذا المورد' });
    }
    next();
  };
}

function requirePasswordChanged(req, res, next) {
  if (req.user && req.user.mustChangePassword) {
    return res.status(403).json({
      code: 'MUST_CHANGE_PASSWORD',
      message: 'يجب تغيير كلمة السر الافتراضية قبل المتابعة',
    });
  }
  next();
}

module.exports = {
  authenticate,
  requireRoles,
  requirePasswordChanged,
};
