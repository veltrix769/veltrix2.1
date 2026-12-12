const db = require('../config/prisma');

async function recordAudit({ userId = null, action, entity, entityId = null, details = null, ipAddress = null }) {
  try {
    await db.prisma.auditLog.create({
      data: {
        userId,
        action,
        entity,
        entityId: entityId !== null && entityId !== undefined ? String(entityId) : null,
        details: details || undefined,
        ipAddress,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { recordAudit };
