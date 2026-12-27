import { query } from '../config/db.js';

export async function logAudit({ userId = null, action, entityType, entityId = null, details = null, req = null }) {
  try {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || null;
    const ua = req?.headers?.['user-agent'] ? String(req.headers['user-agent']).slice(0, 250) : null;
    await query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, action, entityType, entityId, details ? JSON.stringify(details) : null, ip, ua]
    );
  } catch (err) {
    console.warn('[AuditLog] Failed to record audit log:', err.message);
  }
}
