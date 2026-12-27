import { query } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { notifyAdmins } from '../services/notificationService.js';

// ---- Reviews ----
export async function createReview(req, res) {
  const { event_id, rating, title, comment } = req.body;
  const userId = req.user.id;

  const events = await query('SELECT id, title, event_date, status FROM events WHERE id = ? LIMIT 1', [event_id]);
  if (!events.length) throw notFound('Event not found');

  const bookingRows = await query(
    `SELECT id FROM bookings WHERE event_id = ? AND user_id = ? AND booking_status IN ('confirmed', 'completed') AND payment_status = 'paid' LIMIT 1`,
    [event_id, userId]
  );
  if (!bookingRows.length) {
    throw badRequest('Only attendees with a confirmed booking can review this event');
  }

  const existing = await query('SELECT id FROM reviews WHERE event_id = ? AND user_id = ? LIMIT 1', [event_id, userId]);
  if (existing.length) throw conflict('You have already submitted a review for this event');

  const result = await query(
    `INSERT INTO reviews (event_id, user_id, booking_id, rating, title, comment, status)
     VALUES (?, ?, ?, ?, ?, ?, 'published')`,
    [event_id, userId, bookingRows[0].id, rating, title || null, comment]
  );

  return sendSuccess(res, {
    status: 201,
    message: 'Thank you for your review!',
    data: { id: result.insertId },
  });
}

export async function getEventReviews(req, res) {
  const eventId = Number(req.params.id);
  const rows = await query(
    `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.full_name, up.avatar_url
     FROM reviews r
     INNER JOIN users u ON u.id = r.user_id
     LEFT JOIN user_profiles up ON up.user_id = r.user_id
     WHERE r.event_id = ? AND r.status = 'published'
     ORDER BY r.created_at DESC`,
    [eventId]
  );
  const stats = await query(
    `SELECT COUNT(*) AS count, COALESCE(ROUND(AVG(rating), 1), 0) AS average
     FROM reviews WHERE event_id = ? AND status = 'published'`,
    [eventId]
  );
  return sendSuccess(res, { data: { reviews: rows, stats: stats[0] } });
}

// ---- Notifications ----
export async function getNotifications(req, res) {
  const rows = await query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
    [req.user.id]
  );
  const unread = await query('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  return sendSuccess(res, { data: { notifications: rows, unread_count: unread[0].cnt } });
}

export async function markNotificationRead(req, res) {
  const id = Number(req.params.id);
  await query('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ? AND user_id = ?', [id, req.user.id]);
  return sendSuccess(res, { message: 'Notification marked as read' });
}

export async function markAllNotificationsRead(req, res) {
  await query('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0', [req.user.id]);
  return sendSuccess(res, { message: 'All notifications marked as read' });
}

// ---- Wishlist ----
export async function getWishlist(req, res) {
  const rows = await query(
    `SELECT e.id, e.title, e.slug, e.banner_url, e.event_date, e.start_time, e.venue_name, e.city,
            c.name AS category_name, c.color AS category_color,
            COALESCE((SELECT MIN(tt.price) FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1), 0) AS min_price,
            we.created_at AS saved_at
     FROM wishlist_events we
     INNER JOIN wishlists w ON w.id = we.wishlist_id
     INNER JOIN events e ON e.id = we.event_id
     INNER JOIN event_categories c ON c.id = e.category_id
     WHERE w.user_id = ?
     ORDER BY we.created_at DESC`,
    [req.user.id]
  );
  return sendSuccess(res, { data: { events: rows } });
}

export async function toggleWishlist(req, res) {
  const eventId = Number(req.params.eventId);
  let wl = await query('SELECT id FROM wishlists WHERE user_id = ? LIMIT 1', [req.user.id]);
  if (!wl.length) {
    const ins = await query("INSERT INTO wishlists (user_id, name) VALUES (?, 'Saved Events')", [req.user.id]);
    wl = [{ id: ins.insertId }];
  }
  const wishlistId = wl[0].id;
  const existing = await query('SELECT id FROM wishlist_events WHERE wishlist_id = ? AND event_id = ? LIMIT 1', [wishlistId, eventId]);
  if (existing.length) {
    await query('DELETE FROM wishlist_events WHERE id = ?', [existing[0].id]);
    return sendSuccess(res, { message: 'Removed from wishlist', data: { saved: false } });
  }
  await query('INSERT INTO wishlist_events (wishlist_id, event_id) VALUES (?, ?)', [wishlistId, eventId]);
  return sendSuccess(res, { message: 'Saved to wishlist', data: { saved: true } });
}

// ---- Public forms & platform meta ----
export async function subscribeNewsletter(req, res) {
  const { email } = req.body;
  await query(
    `INSERT INTO newsletter_subscribers (email, status) VALUES (?, 'subscribed')
     ON DUPLICATE KEY UPDATE status = 'subscribed'`,
    [email]
  );
  return sendSuccess(res, { status: 201, message: 'Subscribed to EventSphere updates!' });
}

export async function submitContact(req, res) {
  const { name, email, subject, message } = req.body;
  await query(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [name, email, subject, message]
  );
  await notifyAdmins({
    title: 'New Contact Inquiry',
    message: `${name} sent: "${subject}"`,
    type: 'info',
    link: '/admin/dashboard',
  });
  return sendSuccess(res, { status: 201, message: 'Thank you for reaching out! Our team will respond shortly.' });
}

export async function reportEvent(req, res) {
  const eventId = Number(req.params.id);
  const { reason, details } = req.body;
  if (!reason) throw badRequest('Please provide a reason');
  await query('INSERT INTO event_reports (event_id, reported_by, reason, details) VALUES (?, ?, ?, ?)', [
    eventId,
    req.user?.id || null,
    String(reason).slice(0, 160),
    details ? String(details).slice(0, 1000) : null,
  ]);
  return sendSuccess(res, { status: 201, message: 'Event reported for moderator review' });
}

export async function getPublicSettings(_req, res) {
  const rows = await query(
    `SELECT setting_key, setting_value FROM platform_settings
     WHERE setting_key IN ('platform_name','tagline','contact_email','contact_phone','currency','commission_percent','tax_percent')`
  );
  const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return sendSuccess(res, { data: { settings } });
}
