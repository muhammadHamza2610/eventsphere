import { query, withTransaction } from '../config/db.js';
import { badRequest, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { createNotification } from '../services/notificationService.js';
import { sendEmail, emailTemplates } from '../services/emailService.js';
import { logAudit } from '../services/auditService.js';
import { emitEventUpdate } from '../sockets/index.js';

export async function getAdminDashboard(_req, res) {
  const [stats, revenueTrend, roleDist, recentAudits] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM users WHERE role = 'organizer') AS total_organizers,
        (SELECT COUNT(*) FROM events) AS total_events,
        (SELECT COUNT(*) FROM bookings) AS total_bookings,
        (SELECT COALESCE(SUM(total_quantity), 0) FROM bookings WHERE booking_status IN ('confirmed','completed')) AS total_tickets_sold,
        (SELECT COALESCE(SUM(total_amount), 0) FROM bookings WHERE payment_status = 'paid') AS total_revenue,
        (SELECT COUNT(*) FROM events WHERE status = 'pending_approval') AS pending_approvals,
        (SELECT COUNT(*) FROM event_reports WHERE status = 'open') AS reported_events,
        (SELECT COUNT(*) FROM refunds WHERE status = 'requested') AS pending_refunds
    `),
    query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
             COUNT(*) AS bookings,
             COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) AS revenue
      FROM bookings
      GROUP BY month
      ORDER BY month ASC
      LIMIT 12
    `),
    query(`SELECT role, COUNT(*) AS count FROM users GROUP BY role`),
    query(`
      SELECT al.id, al.action, al.entity_type, al.entity_id, al.created_at, u.full_name AS actor_name
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      ORDER BY al.created_at DESC
      LIMIT 12
    `),
  ]);

  return sendSuccess(res, {
    data: {
      stats: stats[0],
      revenue_trend: revenueTrend,
      role_distribution: roleDist,
      recent_audits: recentAudits,
    },
  });
}

export async function getUsers(req, res) {
  const { q, role, status } = req.query;
  const where = ['1=1'];
  const params = [];
  if (q && String(q).trim()) {
    const t = `%${String(q).trim()}%`;
    where.push('(u.full_name LIKE ? OR u.email LIKE ?)');
    params.push(t, t);
  }
  if (role && role !== 'all') {
    where.push('u.role = ?');
    params.push(String(role));
  }
  if (status && status !== 'all') {
    where.push('u.status = ?');
    params.push(String(status));
  }

  const rows = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.email_verified, u.last_login_at, u.created_at,
            op.organization_name, op.verification_status,
            (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings_count,
            (SELECT COUNT(*) FROM events e WHERE e.organizer_id = u.id) AS events_count
     FROM users u
     LEFT JOIN organizer_profiles op ON op.user_id = u.id
     WHERE ${where.join(' AND ')}
     ORDER BY u.created_at DESC
     LIMIT 200`,
    params
  );
  return sendSuccess(res, { data: { users: rows } });
}

export async function updateUserStatusOrRole(req, res) {
  const userId = Number(req.params.id);
  const { status, role, verification_status } = req.body;
  const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!rows.length) throw notFound('User not found');

  if (status && ['active', 'inactive', 'suspended'].includes(status)) {
    if (userId === req.user.id && status !== 'active') throw badRequest('You cannot suspend your own admin account');
    await query('UPDATE users SET status = ? WHERE id = ?', [status, userId]);
  }
  if (role && ['super_admin', 'organizer', 'attendee', 'staff'].includes(role)) {
    await query('UPDATE users SET role = ? WHERE id = ?', [role, userId]);
  }
  if (verification_status && ['pending', 'approved', 'rejected', 'suspended'].includes(verification_status)) {
    await query('UPDATE organizer_profiles SET verification_status = ?, verified_at = NOW(), verified_by = ? WHERE user_id = ?', [
      verification_status,
      req.user.id,
      userId,
    ]);
    await createNotification({
      userId,
      title: 'Organizer Status Updated',
      message: `Your organizer profile is now marked as ${verification_status}.`,
      type: verification_status === 'approved' ? 'success' : 'warning',
      link: '/organizer/dashboard',
    });
  }

  await logAudit({ userId: req.user.id, action: 'ADMIN_USER_UPDATE', entityType: 'user', entityId: userId, details: { status, role, verification_status }, req });
  return sendSuccess(res, { message: 'User updated successfully' });
}

export async function getAllEvents(req, res) {
  const { status, q } = req.query;
  const where = ['1=1'];
  const params = [];
  if (status && status !== 'all') {
    where.push('e.status = ?');
    params.push(String(status));
  }
  if (q && String(q).trim()) {
    const t = `%${String(q).trim()}%`;
    where.push('(e.title LIKE ? OR e.city LIKE ? OR u.full_name LIKE ?)');
    params.push(t, t, t);
  }

  const rows = await query(
    `SELECT e.*, c.name AS category_name, u.full_name AS organizer_name, u.email AS organizer_email,
            op.organization_name,
            COALESCE((SELECT SUM(tt.quantity - tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id), 0) AS tickets_sold,
            COALESCE((SELECT SUM(b.total_amount) FROM bookings b WHERE b.event_id = e.id AND b.payment_status = 'paid'), 0) AS revenue
     FROM events e
     INNER JOIN event_categories c ON c.id = e.category_id
     INNER JOIN users u ON u.id = e.organizer_id
     LEFT JOIN organizer_profiles op ON op.user_id = e.organizer_id
     WHERE ${where.join(' AND ')}
     ORDER BY FIELD(e.status, 'pending_approval', 'published', 'draft', 'unpublished', 'rejected', 'cancelled', 'completed'), e.created_at DESC
     LIMIT 200`,
    params
  );
  return sendSuccess(res, { data: { events: rows } });
}

export async function approveOrRejectEvent(req, res) {
  const eventId = Number(req.params.id);
  const { action, remarks = '', is_featured, is_trending } = req.body;

  const rows = await query(
    `SELECT e.*, u.full_name AS organizer_name, u.email AS organizer_email
     FROM events e INNER JOIN users u ON u.id = e.organizer_id WHERE e.id = ? LIMIT 1`,
    [eventId]
  );
  if (!rows.length) throw notFound('Event not found');
  const event = rows[0];

  if (action === 'approved') {
    await query("UPDATE events SET status = 'published', published_at = NOW() WHERE id = ?", [eventId]);
  } else if (action === 'rejected') {
    await query("UPDATE events SET status = 'rejected' WHERE id = ?", [eventId]);
  } else if (action === 'unpublished') {
    await query("UPDATE events SET status = 'unpublished' WHERE id = ?", [eventId]);
  } else if (action === 'feature_toggle') {
    await query(
      `UPDATE events SET
         is_featured = COALESCE(?, is_featured),
         is_trending = COALESCE(?, is_trending)
       WHERE id = ?`,
      [is_featured !== undefined ? (is_featured ? 1 : 0) : null, is_trending !== undefined ? (is_trending ? 1 : 0) : null, eventId]
    );
  } else {
    throw badRequest('Invalid moderation action');
  }

  if (['approved', 'rejected', 'unpublished'].includes(action)) {
    await query('INSERT INTO event_approvals (event_id, admin_user_id, action, remarks) VALUES (?, ?, ?, ?)', [
      eventId,
      req.user.id,
      action,
      remarks || null,
    ]);
    await createNotification({
      userId: event.organizer_id,
      title: `Event ${action}`,
      message: `Your event "${event.title}" has been ${action}.${remarks ? ` Remarks: ${remarks}` : ''}`,
      type: action === 'approved' ? 'success' : 'warning',
      link: '/organizer/dashboard',
    });
    await sendEmail({
      to: event.organizer_email,
      ...emailTemplates.eventApproval(event.organizer_name, event.title, action, remarks),
    });
    emitEventUpdate(eventId, 'event:status', { eventId, status: action === 'approved' ? 'published' : action });
  }

  await logAudit({ userId: req.user.id, action: `EVENT_${action.toUpperCase()}`, entityType: 'event', entityId: eventId, details: { remarks }, req });
  return sendSuccess(res, { message: `Event ${action.replace('_', ' ')} successfully` });
}

export async function getAllBookings(req, res) {
  const { q, status } = req.query;
  const where = ['1=1'];
  const params = [];
  if (q && String(q).trim()) {
    const t = `%${String(q).trim()}%`;
    where.push('(b.booking_reference LIKE ? OR b.attendee_email LIKE ? OR b.attendee_name LIKE ? OR e.title LIKE ?)');
    params.push(t, t, t, t);
  }
  if (status && status !== 'all') {
    where.push('b.booking_status = ?');
    params.push(String(status));
  }

  const rows = await query(
    `SELECT b.*, e.title AS event_title, e.event_date,
            (SELECT p.transaction_reference FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS transaction_reference
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE ${where.join(' AND ')}
     ORDER BY b.created_at DESC
     LIMIT 200`,
    params
  );
  return sendSuccess(res, { data: { bookings: rows } });
}

export async function getRefunds(_req, res) {
  const rows = await query(
    `SELECT r.*, b.booking_reference, b.currency, e.title AS event_title, u.full_name, u.email
     FROM refunds r
     INNER JOIN bookings b ON b.id = r.booking_id
     INNER JOIN events e ON e.id = b.event_id
     INNER JOIN users u ON u.id = r.user_id
     ORDER BY r.created_at DESC`
  );
  return sendSuccess(res, { data: { refunds: rows } });
}

export async function processRefund(req, res) {
  const refundId = Number(req.params.id);
  const { action, admin_notes = '' } = req.body;
  if (!['processed', 'rejected'].includes(action)) throw badRequest('Action must be processed or rejected');

  const refund = await withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT * FROM refunds WHERE id = ? FOR UPDATE', [refundId]);
    if (!rows.length) throw notFound('Refund request not found');
    const r = rows[0];
    await conn.execute(
      'UPDATE refunds SET status = ?, admin_notes = ?, processed_by = ?, processed_at = NOW() WHERE id = ?',
      [action, admin_notes || null, req.user.id, refundId]
    );
    if (action === 'processed') {
      await conn.execute("UPDATE bookings SET payment_status = 'refunded', booking_status = 'cancelled' WHERE id = ?", [r.booking_id]);
      await conn.execute("UPDATE payments SET status = 'refunded' WHERE booking_id = ?", [r.booking_id]);
      await conn.execute("UPDATE tickets SET status = 'refunded' WHERE booking_id = ?", [r.booking_id]);
    }
    return r;
  });

  await createNotification({
    userId: refund.user_id,
    title: action === 'processed' ? 'Refund Processed' : 'Refund Request Declined',
    message: `Your refund request of ${refund.amount} has been ${action}.${admin_notes ? ` Note: ${admin_notes}` : ''}`,
    type: action === 'processed' ? 'success' : 'warning',
    link: `/bookings/${refund.booking_id}`,
  });

  await logAudit({ userId: req.user.id, action: `REFUND_${action.toUpperCase()}`, entityType: 'refund', entityId: refundId, req });
  return sendSuccess(res, { message: `Refund marked as ${action}` });
}

export async function getAllReviews(_req, res) {
  const rows = await query(
    `SELECT r.*, e.title AS event_title, u.full_name, u.email
     FROM reviews r
     INNER JOIN events e ON e.id = r.event_id
     INNER JOIN users u ON u.id = r.user_id
     ORDER BY r.created_at DESC`
  );
  return sendSuccess(res, { data: { reviews: rows } });
}

export async function moderateReview(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body;
  if (!['published', 'hidden', 'delete'].includes(status)) throw badRequest('Invalid review moderation status');
  if (status === 'delete') {
    await query('DELETE FROM reviews WHERE id = ?', [id]);
  } else {
    await query('UPDATE reviews SET status = ? WHERE id = ?', [status, id]);
  }
  await logAudit({ userId: req.user.id, action: `REVIEW_${status.toUpperCase()}`, entityType: 'review', entityId: id, req });
  return sendSuccess(res, { message: 'Review updated' });
}

export async function getSettings(_req, res) {
  const rows = await query('SELECT setting_key, setting_value, setting_group, description FROM platform_settings ORDER BY setting_group, setting_key');
  const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return sendSuccess(res, { data: { settings, rows } });
}

export async function updateSettings(req, res) {
  const entries = Object.entries(req.body || {});
  for (const [key, value] of entries) {
    if (!/^[a-z0-9_]{2,60}$/.test(key)) continue;
    await query(
      `INSERT INTO platform_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [key, String(value ?? ''), req.user.id]
    );
  }
  await logAudit({ userId: req.user.id, action: 'SETTINGS_UPDATE', entityType: 'platform_settings', details: req.body, req });
  return sendSuccess(res, { message: 'Platform settings saved' });
}

export async function getAuditLogs(_req, res) {
  const rows = await query(
    `SELECT al.*, u.full_name AS actor_name, u.email AS actor_email
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.created_at DESC
     LIMIT 100`
  );
  return sendSuccess(res, { data: { logs: rows } });
}

export async function assignStaffToEvent(req, res) {
  const { event_id, staff_user_id, gate_name = 'Main Gate' } = req.body;
  await query(
    `INSERT INTO staff_event_assignments (event_id, staff_user_id, assigned_by, gate_name, is_active)
     VALUES (?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE gate_name = VALUES(gate_name), is_active = 1`,
    [Number(event_id), Number(staff_user_id), req.user.id, gate_name]
  );
  return sendSuccess(res, { message: 'Staff assigned to event' });
}
