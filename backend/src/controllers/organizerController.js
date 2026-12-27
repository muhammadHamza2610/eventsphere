import { query } from '../config/db.js';
import { forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { csvEscape } from '../utils/helpers.js';

export async function getOrganizerDashboard(req, res) {
  const orgId = req.user.id;
  const isAdmin = req.user.role === 'super_admin';
  const whereEvent = isAdmin ? '1=1' : 'e.organizer_id = ?';
  const params = isAdmin ? [] : [orgId];

  const [statsRows, upcomingRows, recentBookings] = await Promise.all([
    query(
      `SELECT
         COUNT(DISTINCT e.id) AS total_events,
         COUNT(DISTINCT CASE WHEN e.status = 'published' THEN e.id END) AS active_events,
         COUNT(DISTINCT CASE WHEN e.status = 'pending_approval' THEN e.id END) AS pending_events,
         COALESCE((SELECT SUM(b.total_quantity) FROM bookings b INNER JOIN events e2 ON e2.id = b.event_id WHERE ${isAdmin ? '1=1' : 'e2.organizer_id = ?'} AND b.booking_status IN ('confirmed','completed')), 0) AS total_tickets_sold,
         COALESCE((SELECT SUM(b.total_amount) FROM bookings b INNER JOIN events e2 ON e2.id = b.event_id WHERE ${isAdmin ? '1=1' : 'e2.organizer_id = ?'} AND b.payment_status = 'paid'), 0) AS total_revenue,
         COALESCE((SELECT COUNT(DISTINCT b.user_id) FROM bookings b INNER JOIN events e2 ON e2.id = b.event_id WHERE ${isAdmin ? '1=1' : 'e2.organizer_id = ?'} AND b.booking_status IN ('confirmed','completed')), 0) AS total_attendees
       FROM events e
       WHERE ${whereEvent}`,
      [...params, ...params, ...params, ...params]
    ),
    query(
      `SELECT e.id, e.title, e.event_date, e.city, e.status, e.capacity,
              COALESCE((SELECT SUM(tt.quantity - tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id), 0) AS sold
       FROM events e
       WHERE ${whereEvent} AND e.event_date >= CURDATE()
       ORDER BY e.event_date ASC LIMIT 6`,
      params
    ),
    query(
      `SELECT b.id, b.booking_reference, b.attendee_name, b.attendee_email, b.total_quantity,
              b.total_amount, b.currency, b.payment_status, b.booking_status, b.created_at,
              e.title AS event_title
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE ${whereEvent}
       ORDER BY b.created_at DESC LIMIT 8`,
      params
    ),
  ]);

  return sendSuccess(res, {
    data: {
      stats: statsRows[0],
      upcoming_events: upcomingRows,
      recent_bookings: recentBookings,
    },
  });
}

export async function getOrganizerEvents(req, res) {
  const isAdmin = req.user.role === 'super_admin';
  const rows = await query(
    `SELECT e.*, c.name AS category_name, c.color AS category_color,
            COALESCE((SELECT SUM(tt.quantity - tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id), 0) AS tickets_sold,
            COALESCE((SELECT SUM(tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id), 0) AS available_tickets,
            COALESCE((SELECT SUM(b.total_amount) FROM bookings b WHERE b.event_id = e.id AND b.payment_status = 'paid'), 0) AS revenue
     FROM events e
     INNER JOIN event_categories c ON c.id = e.category_id
     WHERE ${isAdmin ? '1=1' : 'e.organizer_id = ?'}
     ORDER BY e.created_at DESC`,
    isAdmin ? [] : [req.user.id]
  );
  return sendSuccess(res, { data: { events: rows } });
}

export async function getOrganizerAnalytics(req, res) {
  const isAdmin = req.user.role === 'super_admin';
  const ownerClause = isAdmin ? '1=1' : 'e.organizer_id = ?';
  const params = isAdmin ? [] : [req.user.id];

  const [dailySales, monthlyRevenue, categoryPerf, eventRevenue] = await Promise.all([
    query(
      `SELECT DATE_FORMAT(b.created_at, '%Y-%m-%d') AS day,
              COUNT(*) AS bookings,
              COALESCE(SUM(b.total_quantity), 0) AS tickets,
              COALESCE(SUM(b.total_amount), 0) AS revenue
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE ${ownerClause} AND b.payment_status = 'paid' AND b.created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY day
       ORDER BY day ASC`,
      params
    ),
    query(
      `SELECT DATE_FORMAT(b.created_at, '%Y-%m') AS month,
              COALESCE(SUM(b.total_amount), 0) AS revenue,
              COALESCE(SUM(b.total_quantity), 0) AS tickets
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE ${ownerClause} AND b.payment_status = 'paid'
       GROUP BY month
       ORDER BY month ASC
       LIMIT 12`,
      params
    ),
    query(
      `SELECT tt.name AS ticket_type,
              SUM(bi.quantity) AS sold,
              SUM(bi.line_total) AS revenue
       FROM booking_items bi
       INNER JOIN bookings b ON b.id = bi.booking_id
       INNER JOIN ticket_types tt ON tt.id = bi.ticket_type_id
       INNER JOIN events e ON e.id = b.event_id
       WHERE ${ownerClause} AND b.payment_status = 'paid'
       GROUP BY tt.name
       ORDER BY revenue DESC
       LIMIT 8`,
      params
    ),
    query(
      `SELECT e.id, e.title,
              COALESCE(SUM(CASE WHEN b.payment_status = 'paid' THEN b.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN b.payment_status = 'paid' THEN b.total_quantity ELSE 0 END), 0) AS tickets_sold
       FROM events e
       LEFT JOIN bookings b ON b.event_id = e.id
       WHERE ${ownerClause}
       GROUP BY e.id, e.title
       ORDER BY revenue DESC
       LIMIT 8`,
      params
    ),
  ]);

  return sendSuccess(res, {
    data: { daily_sales: dailySales, monthly_revenue: monthlyRevenue, category_performance: categoryPerf, event_revenue: eventRevenue },
  });
}

export async function getOrganizerAttendees(req, res) {
  const { event_id, q, status } = req.query;
  const isAdmin = req.user.role === 'super_admin';
  const where = [isAdmin ? '1=1' : 'e.organizer_id = ?'];
  const params = isAdmin ? [] : [req.user.id];

  if (event_id) {
    where.push('e.id = ?');
    params.push(Number(event_id));
  }
  if (status && status !== 'all') {
    where.push('b.booking_status = ?');
    params.push(String(status));
  }
  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    where.push('(b.attendee_name LIKE ? OR b.attendee_email LIKE ? OR b.booking_reference LIKE ?)');
    params.push(term, term, term);
  }

  const rows = await query(
    `SELECT b.id, b.booking_reference, b.attendee_name, b.attendee_email, b.attendee_phone,
            b.total_quantity, b.total_amount, b.currency, b.payment_method, b.payment_status,
            b.booking_status, b.created_at, e.id AS event_id, e.title AS event_title,
            (SELECT GROUP_CONCAT(t.ticket_code SEPARATOR ', ') FROM tickets t WHERE t.booking_id = b.id) AS ticket_codes,
            (SELECT SUM(CASE WHEN t.status = 'used' THEN 1 ELSE 0 END) FROM tickets t WHERE t.booking_id = b.id) AS checked_in_tickets
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE ${where.join(' AND ')}
     ORDER BY b.created_at DESC
     LIMIT 300`,
    params
  );

  return sendSuccess(res, { data: { attendees: rows } });
}

export async function exportAttendeesCsv(req, res) {
  const eventId = Number(req.query.event_id || 0);
  const isAdmin = req.user.role === 'super_admin';

  if (eventId) {
    const ev = await query('SELECT id, organizer_id, title FROM events WHERE id = ? LIMIT 1', [eventId]);
    if (!ev.length) throw notFound('Event not found');
    if (!isAdmin && ev[0].organizer_id !== req.user.id) throw forbidden();
  }

  const where = [isAdmin ? '1=1' : 'e.organizer_id = ?'];
  const params = isAdmin ? [] : [req.user.id];
  if (eventId) {
    where.push('e.id = ?');
    params.push(eventId);
  }

  const rows = await query(
    `SELECT b.booking_reference, e.title AS event_title, b.attendee_name, b.attendee_email,
            b.attendee_phone, b.total_quantity, b.total_amount, b.currency,
            b.payment_status, b.booking_status, b.created_at,
            (SELECT GROUP_CONCAT(t.ticket_code SEPARATOR '; ') FROM tickets t WHERE t.booking_id = b.id) AS ticket_codes
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE ${where.join(' AND ')}
     ORDER BY b.created_at DESC`,
    params
  );

  const headers = ['Booking Reference', 'Event', 'Attendee Name', 'Email', 'Phone', 'Qty', 'Total', 'Currency', 'Payment Status', 'Booking Status', 'Ticket Codes', 'Booked At'];
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) =>
      [
        r.booking_reference,
        r.event_title,
        r.attendee_name,
        r.attendee_email,
        r.attendee_phone,
        r.total_quantity,
        r.total_amount,
        r.currency,
        r.payment_status,
        r.booking_status,
        r.ticket_codes,
        r.created_at,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="eventsphere-attendees.csv"');
  return res.send(lines.join('\r\n'));
}
