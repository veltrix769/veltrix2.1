const { ZodError } = require('zod');

function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: 'بيانات الإدخال غير صالحة',
      errors: err.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      message: 'القيمة مدخلة مسبقاً وتعارضت مع سجل موجود',
      meta: err.meta,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({ message: 'السجل المطلوب غير موجود' });
  }

  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error('Unhandled error:', err);
  }

  res.status(status).json({
    message: err.message || 'حدث خطأ داخلي في الخادم',
  });
}

module.exports = errorHandler;
