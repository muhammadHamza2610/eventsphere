import { query } from '../config/db.js';
import { emitToUser } from '../sockets/index.js';

export async function createNotification({ userId, title, message, type = 'info', link = null }) {
  try {
    const result = await query(
      `INSERT INTO notifications (user_id, title, message, type, link)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, title, message, type, link]
    );
    const notification = {
      id: result.insertId,
      user_id: userId,
      title,
      message,
      type,
      link,
      is_read: 0,
      created_at: new Date().toISOString(),
    };
    emitToUser(userId, 'notification:new', notification);
    return notification;
  } catch (err) {
    console.warn('[Notification] Failed creating notification:', err.message);
    return null;
  }
}

export async function notifyAdmins({ title, message, type = 'system', link = '/admin/dashboard' }) {
  try {
    const admins = await query("SELECT id FROM users WHERE role = 'super_admin' AND status = 'active'");
    await Promise.all(admins.map((a) => createNotification({ userId: a.id, title, message, type, link })));
  } catch (err) {
    console.warn('[Notification] Failed notifying admins:', err.message);
  }
}
