import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { badRequest, forbidden, notFound, conflict } from '../utils/errors.js';
import { sendSuccess, parsePagination, buildPaginationMeta } from '../utils/response.js';
import { uniqueSlug, toMysqlDateTime } from '../utils/helpers.js';
import { generateSeatsForEvent, releaseExpiredReservations } from '../services/seatService.js';
import { notifyAdmins, createNotification } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';
import { emitEventUpdate } from '../sockets/index.js';

export async function getCategories(_req, res) {
  const rows = await query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM events e WHERE e.category_id = c.id AND e.status = 'published') AS event_count
     FROM event_categories c
     WHERE c.is_active = 1
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  return sendSuccess(res, { data: { categories: rows } });
}

export async function getCities(_req, res) {
  const rows = await query(
    `SELECT city, COUNT(*) AS event_count
     FROM events
     WHERE status = 'published'
     GROUP BY city
     ORDER BY event_count DESC, city ASC`
  );
  return sendSuccess(res, { data: { cities: rows } });
}

export async function listEvents(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 12, 50);
  const {
    q,
    category,
    city,
    venue,
    date,
    date_from,
    date_to,
    min_price,
    max_price,
    featured,
    trending,
    sort = 'date_asc',
    upcoming,
  } = req.query;

  const where = ["e.status = 'published'"];
  const params = [];

  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    where.push('(e.title LIKE ? OR e.short_description LIKE ? OR e.venue_name LIKE ? OR e.city LIKE ? OR c.name LIKE ?)');
    params.push(term, term, term, term, term);
  }
  if (category && category !== 'all') {
    if (/^\d+$/.test(String(category))) {
      where.push('e.category_id = ?');
      params.push(Number(category));
    } else {
      where.push('c.slug = ?');
      params.push(String(category));
    }
  }
  if (city && city !== 'all') {
    where.push('LOWER(e.city) = LOWER(?)');
    params.push(String(city).trim());
  }
  if (venue && String(venue).trim()) {
    where.push('e.venue_name LIKE ?');
    params.push(`%${String(venue).trim()}%`);
  }
  if (date) {
    where.push('e.event_date = ?');
    params.push(String(date));
  }
  if (date_from) {
    where.push('e.event_date >= ?');
    params.push(String(date_from));
  }
  if (date_to) {
    where.push('e.event_date <= ?');
    params.push(String(date_to));
  }
  if (featured === 'true' || featured === '1') {
    where.push('e.is_featured = 1');
  }
  if (trending === 'true' || trending === '1') {
    where.push('e.is_trending = 1');
  }
  if (upcoming === 'true' || upcoming === '1') {
    where.push('e.event_date >= CURDATE()');
  }
  if (min_price !== undefined && min_price !== '') {
    where.push('EXISTS (SELECT 1 FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1 AND tt.price >= ?)');
    params.push(Number(min_price));
  }
  if (max_price !== undefined && max_price !== '') {
    where.push('EXISTS (SELECT 1 FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1 AND tt.price <= ?)');
    params.push(Number(max_price));
  }

  const orderMap = {
    date_asc: 'e.event_date ASC, e.start_time ASC',
    date_desc: 'e.event_date DESC, e.start_time DESC',
    newest: 'e.created_at DESC',
    popular: 'tickets_sold DESC, e.views_count DESC',
    price_asc: 'min_price ASC',
    price_desc: 'min_price DESC',
  };
  const orderBy = orderMap[sort] || orderMap.date_asc;
  const whereSql = where.join(' AND ');

  const countRows = await query(
    `SELECT COUNT(*) AS total
     FROM events e
     INNER JOIN event_categories c ON c.id = e.category_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await query(
    `SELECT e.id, e.title, e.slug, e.short_description, e.banner_url, e.event_date, e.end_date,
            e.start_time, e.end_time, e.venue_name, e.city, e.capacity, e.has_seating,
            e.is_featured, e.is_trending, e.status, e.views_count, e.created_at,
            c.id AS category_id, c.name AS category_name, c.slug AS category_slug, c.color AS category_color,
            COALESCE(op.organization_name, u.full_name) AS organizer_name,
            COALESCE((SELECT MIN(tt.price) FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1), 0) AS min_price,
            COALESCE((SELECT MAX(tt.price) FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1), 0) AS max_price,
            COALESCE((SELECT SUM(tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1), 0) AS available_tickets,
            COALESCE((SELECT SUM(tt.quantity - tt.available_quantity) FROM ticket_types tt WHERE tt.event_id = e.id AND tt.is_active = 1), 0) AS tickets_sold,
            COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.event_id = e.id AND r.status = 'published'), 0) AS avg_rating,
            (SELECT COUNT(*) FROM reviews r WHERE r.event_id = e.id AND r.status = 'published') AS review_count
     FROM events e
     INNER JOIN event_categories c ON c.id = e.category_id
     INNER JOIN users u ON u.id = e.organizer_id
     LEFT JOIN organizer_profiles op ON op.user_id = e.organizer_id
     WHERE ${whereSql}
     ORDER BY ${orderBy}
     LIMIT ${limit} OFFSET ${offset}`,
    params
  );

  return sendSuccess(res, {
    data: { events: rows },
    meta: buildPaginationMeta(countRows[0].total, page, limit),
  });
}

export async function getEventById(req, res) {
  const idOrSlug = req.params.id;
  const isNumeric = /^\d+$/.test(String(idOrSlug));

  const rows = await query(
    `SELECT e.*,
            c.name AS category_name, c.slug AS category_slug, c.color AS category_color,
            u.full_name AS organizer_user_name, u.email AS organizer_user_email,
            op.organization_name, op.description AS organizer_description,
            op.website_url AS organizer_website, op.logo_url AS organizer_logo,
            op.verification_status AS organizer_verified,
            COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.event_id = e.id AND r.status = 'published'), 0) AS avg_rating,
            (SELECT COUNT(*) FROM reviews r WHERE r.event_id = e.id AND r.status = 'published') AS review_count
     FROM events e
     INNER JOIN event_categories c ON c.id = e.category_id
     INNER JOIN users u ON u.id = e.organizer_id
     LEFT JOIN organizer_profiles op ON op.user_id = e.organizer_id
     WHERE ${isNumeric ? 'e.id = ?' : 'e.slug = ?'} LIMIT 1`,
    [isNumeric ? Number(idOrSlug) : String(idOrSlug)]
  );

  if (!rows.length) throw notFound('Event not found');
  const event = rows[0];

  // Non-published events only visible to owner or super_admin
  const isOwner = req.user && req.user.id === event.organizer_id;
  const isAdmin = req.user && req.user.role === 'super_admin';
  if (event.status !== 'published' && event.status !== 'completed' && !isOwner && !isAdmin) {
    throw notFound('Event is not publicly available');
  }

  // Increment view count asynchronously
  query('UPDATE events SET views_count = views_count + 1 WHERE id = ?', [event.id]).catch(() => {});

  const [ticketTypes, images, reviews] = await Promise.all([
    query('SELECT * FROM ticket_types WHERE event_id = ? AND is_active = 1 ORDER BY price ASC', [event.id]),
    query('SELECT * FROM event_images WHERE event_id = ? ORDER BY is_primary DESC, sort_order ASC', [event.id]),
    query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.full_name, up.avatar_url
       FROM reviews r
       INNER JOIN users u ON u.id = r.user_id
       LEFT JOIN user_profiles up ON up.user_id = r.user_id
       WHERE r.event_id = ? AND r.status = 'published'
       ORDER BY r.created_at DESC
       LIMIT 20`,
      [event.id]
    ),
  ]);

  let isWishlisted = false;
  if (req.user) {
    const wl = await query(
      `SELECT we.id FROM wishlist_events we
       INNER JOIN wishlists w ON w.id = we.wishlist_id
       WHERE w.user_id = ? AND we.event_id = ? LIMIT 1`,
      [req.user.id, event.id]
    );
    isWishlisted = wl.length > 0;
  }

  return sendSuccess(res, {
    data: {
      event: {
        ...event,
        ticket_types: ticketTypes,
        images,
        reviews,
        is_wishlisted: isWishlisted,
      },
    },
  });
}

export async function getEventSeats(req, res) {
  const eventId = Number(req.params.id);
  await releaseExpiredReservations(eventId);

  const events = await query('SELECT id, title, has_seating, seat_rows, seat_cols FROM events WHERE id = ? LIMIT 1', [eventId]);
  if (!events.length) throw notFound('Event not found');

  const seats = await query(
    `SELECT s.id, s.event_id, s.ticket_type_id, s.section, s.row_label, s.seat_number,
            s.seat_code, s.seat_type, s.price, s.status,
            tt.name AS ticket_type_name, tt.color AS ticket_type_color,
            sr.user_id AS reserved_by_user_id, sr.expires_at AS reservation_expires_at
     FROM seats s
     LEFT JOIN ticket_types tt ON tt.id = s.ticket_type_id
     LEFT JOIN seat_reservations sr ON sr.seat_id = s.id AND sr.status = 'active' AND sr.expires_at > NOW()
     WHERE s.event_id = ?
     ORDER BY s.row_label ASC, s.seat_number ASC`,
    [eventId]
  );

  const formatted = seats.map((s) => ({
    ...s,
    reserved_by_me: req.user ? s.reserved_by_user_id === req.user.id : false,
  }));

  return sendSuccess(res, {
    data: {
      event: events[0],
      seats: formatted,
    },
  });
}

export async function reserveSeats(req, res) {
  const eventId = Number(req.params.id);
  const { seat_ids } = req.body;
  const userId = req.user.id;

  await releaseExpiredReservations(eventId);

  const expiresAt = new Date(Date.now() + env.seatReservationMinutes * 60 * 1000);
  const expiresMysql = toMysqlDateTime(expiresAt);

  const reserved = await withTransaction(async (conn) => {
    const placeholders = seat_ids.map(() => '?').join(',');
    const [seatRows] = await conn.execute(
      `SELECT id, seat_code, status, price, ticket_type_id
       FROM seats WHERE event_id = ? AND id IN (${placeholders}) FOR UPDATE`,
      [eventId, ...seat_ids]
    );

    if (seatRows.length !== seat_ids.length) {
      throw badRequest('One or more selected seats do not exist for this event');
    }

    for (const s of seatRows) {
      if (s.status === 'booked') throw conflict(`Seat ${s.seat_code} is already booked`);
      if (s.status === 'disabled') throw conflict(`Seat ${s.seat_code} is unavailable`);
      if (s.status === 'reserved') {
        const [mine] = await conn.execute(
          `SELECT id FROM seat_reservations WHERE seat_id = ? AND user_id = ? AND status = 'active' AND expires_at > NOW() LIMIT 1`,
          [s.id, userId]
        );
        if (!mine.length) throw conflict(`Seat ${s.seat_code} is temporarily reserved by another attendee`);
      }
    }

    // Release previous active reservations by this user for other seats on this event
    await conn.execute(
      `UPDATE seats s
       INNER JOIN seat_reservations sr ON sr.seat_id = s.id
       SET s.status = 'available', sr.status = 'released'
       WHERE sr.event_id = ? AND sr.user_id = ? AND sr.status = 'active' AND sr.seat_id NOT IN (${placeholders})`,
      [eventId, userId, ...seat_ids]
    );

    for (const s of seatRows) {
      await conn.execute("UPDATE seats SET status = 'reserved' WHERE id = ?", [s.id]);
      const [existing] = await conn.execute(
        "SELECT id FROM seat_reservations WHERE seat_id = ? AND user_id = ? AND status = 'active' LIMIT 1",
        [s.id, userId]
      );
      if (existing.length) {
        await conn.execute('UPDATE seat_reservations SET expires_at = ? WHERE id = ?', [expiresMysql, existing[0].id]);
      } else {
        await conn.execute(
          `INSERT INTO seat_reservations (seat_id, event_id, user_id, status, expires_at)
           VALUES (?, ?, ?, 'active', ?)`,
          [s.id, eventId, userId, expiresMysql]
        );
      }
    }

    return seatRows;
  });

  emitEventUpdate(eventId, 'seats:updated', { eventId, seat_ids, action: 'reserved' });

  return sendSuccess(res, {
    message: `Reserved ${reserved.length} seat(s) for ${env.seatReservationMinutes} minutes`,
    data: { reserved_seats: reserved, expires_at: expiresAt.toISOString() },
  });
}

export async function createEvent(req, res) {
  const payload = req.body;
  const organizerId = req.user.id;
  const status = req.user.role === 'super_admin' ? 'published' : payload.status || 'pending_approval';
  const slug = uniqueSlug(payload.title);

  const created = await withTransaction(async (conn) => {
    const [result] = await conn.execute(
      `INSERT INTO events (
        organizer_id, category_id, title, slug, short_description, description, banner_url,
        event_date, end_date, start_time, end_time, venue_name, address, city, country, maps_url,
        contact_name, contact_email, contact_phone, capacity, has_seating, seat_rows, seat_cols,
        registration_open_at, registration_close_at, terms_and_conditions, status, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        organizerId,
        payload.category_id,
        payload.title,
        slug,
        payload.short_description || payload.description.slice(0, 200),
        payload.description,
        payload.banner_url || null,
        payload.event_date,
        payload.end_date || payload.event_date,
        payload.start_time,
        payload.end_time,
        payload.venue_name,
        payload.address,
        payload.city,
        payload.country || 'Pakistan',
        payload.maps_url || null,
        payload.contact_name || req.user.full_name,
        payload.contact_email || req.user.email,
        payload.contact_phone || req.user.phone || null,
        payload.capacity,
        payload.has_seating ? 1 : 0,
        payload.has_seating ? payload.seat_rows || 6 : 0,
        payload.has_seating ? payload.seat_cols || 10 : 0,
        payload.registration_open_at || null,
        payload.registration_close_at || null,
        payload.terms_and_conditions || null,
        status,
        status === 'published' ? toMysqlDateTime() : null,
      ]
    );
    const eventId = result.insertId;

    const insertedTicketTypes = [];
    for (const tt of payload.ticket_types) {
      const [ttRes] = await conn.execute(
        `INSERT INTO ticket_types (event_id, name, description, price, quantity, available_quantity, max_per_order, sales_start_at, sales_end_at, color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          tt.name,
          tt.description || null,
          tt.price,
          tt.quantity,
          tt.quantity,
          tt.max_per_order || 10,
          tt.sales_start_at || null,
          tt.sales_end_at || null,
          tt.color || '#4338CA',
        ]
      );
      insertedTicketTypes.push({ id: ttRes.insertId, ...tt });
    }

    if (payload.banner_url) {
      await conn.execute(
        'INSERT INTO event_images (event_id, image_url, is_primary, sort_order) VALUES (?, ?, 1, 0)',
        [eventId, payload.banner_url]
      );
    }

    if (payload.has_seating) {
      await generateSeatsForEvent(conn, {
        eventId,
        rows: payload.seat_rows || 6,
        cols: payload.seat_cols || 10,
        ticketTypes: insertedTicketTypes,
      });
    }

    if (status === 'pending_approval') {
      await conn.execute(
        "INSERT INTO event_approvals (event_id, action, remarks) VALUES (?, 'submitted', 'Submitted by organizer for review')",
        [eventId]
      );
    }

    return { eventId, slug, status };
  });

  if (created.status === 'pending_approval') {
    await notifyAdmins({
      title: 'New Event Awaiting Approval',
      message: `"${payload.title}" has been submitted by ${req.user.full_name} for review.`,
      type: 'event',
      link: '/admin/dashboard?tab=events',
    });
  }

  await logAudit({
    userId: req.user.id,
    action: 'EVENT_CREATE',
    entityType: 'event',
    entityId: created.eventId,
    details: { title: payload.title, status: created.status },
    req,
  });

  return sendSuccess(res, {
    status: 201,
    message: created.status === 'pending_approval' ? 'Event submitted for admin approval' : 'Event created successfully',
    data: { id: created.eventId, slug: created.slug, status: created.status },
  });
}

export async function updateEvent(req, res) {
  const eventId = Number(req.params.id);
  const existingRows = await query('SELECT * FROM events WHERE id = ? LIMIT 1', [eventId]);
  if (!existingRows.length) throw notFound('Event not found');
  const existing = existingRows[0];

  if (req.user.role !== 'super_admin' && existing.organizer_id !== req.user.id) {
    throw forbidden('You can only edit your own events');
  }

  const p = req.body;
  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE events SET
         category_id = COALESCE(?, category_id),
         title = COALESCE(?, title),
         short_description = COALESCE(?, short_description),
         description = COALESCE(?, description),
         banner_url = COALESCE(?, banner_url),
         event_date = COALESCE(?, event_date),
         end_date = COALESCE(?, end_date),
         start_time = COALESCE(?, start_time),
         end_time = COALESCE(?, end_time),
         venue_name = COALESCE(?, venue_name),
         address = COALESCE(?, address),
         city = COALESCE(?, city),
         maps_url = COALESCE(?, maps_url),
         contact_name = COALESCE(?, contact_name),
         contact_email = COALESCE(?, contact_email),
         contact_phone = COALESCE(?, contact_phone),
         capacity = COALESCE(?, capacity),
         terms_and_conditions = COALESCE(?, terms_and_conditions)
       WHERE id = ?`,
      [
        p.category_id ?? null,
        p.title ?? null,
        p.short_description ?? null,
        p.description ?? null,
        p.banner_url ?? null,
        p.event_date ?? null,
        p.end_date ?? null,
        p.start_time ?? null,
        p.end_time ?? null,
        p.venue_name ?? null,
        p.address ?? null,
        p.city ?? null,
        p.maps_url ?? null,
        p.contact_name ?? null,
        p.contact_email ?? null,
        p.contact_phone ?? null,
        p.capacity ?? null,
        p.terms_and_conditions ?? null,
        eventId,
      ]
    );

    if (Array.isArray(p.ticket_types) && p.ticket_types.length > 0) {
      for (const tt of p.ticket_types) {
        if (tt.id) {
          const [cur] = await conn.execute('SELECT quantity, available_quantity FROM ticket_types WHERE id = ? AND event_id = ?', [tt.id, eventId]);
          if (cur.length) {
            const sold = cur[0].quantity - cur[0].available_quantity;
            const newQty = Math.max(sold, Number(tt.quantity));
            const newAvail = newQty - sold;
            await conn.execute(
              `UPDATE ticket_types SET name = ?, description = ?, price = ?, quantity = ?, available_quantity = ?, max_per_order = ?, color = ?
               WHERE id = ? AND event_id = ?`,
              [tt.name, tt.description || null, tt.price, newQty, newAvail, tt.max_per_order || 10, tt.color || '#4338CA', tt.id, eventId]
            );
          }
        } else {
          await conn.execute(
            `INSERT INTO ticket_types (event_id, name, description, price, quantity, available_quantity, max_per_order, color)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [eventId, tt.name, tt.description || null, tt.price, tt.quantity, tt.quantity, tt.max_per_order || 10, tt.color || '#4338CA']
          );
        }
      }
    }
  });

  emitEventUpdate(eventId, 'event:updated', { eventId });
  await logAudit({ userId: req.user.id, action: 'EVENT_UPDATE', entityType: 'event', entityId: eventId, req });

  return sendSuccess(res, { message: 'Event updated successfully' });
}

export async function updateEventStatus(req, res) {
  const eventId = Number(req.params.id);
  const { status } = req.body;
  const rows = await query('SELECT * FROM events WHERE id = ? LIMIT 1', [eventId]);
  if (!rows.length) throw notFound('Event not found');
  const event = rows[0];

  const isAdmin = req.user.role === 'super_admin';
  const isOwner = event.organizer_id === req.user.id;
  if (!isAdmin && !isOwner) throw forbidden();

  const allowedOrganizer = ['draft', 'pending_approval', 'unpublished', 'cancelled'];
  if (!isAdmin && !allowedOrganizer.includes(status)) {
    throw forbidden('Organizers must submit events for admin approval before publishing');
  }

  await query(
    `UPDATE events SET status = ?, published_at = CASE WHEN ? = 'published' THEN NOW() ELSE published_at END WHERE id = ?`,
    [status, status, eventId]
  );

  if (status === 'pending_approval') {
    await query("INSERT INTO event_approvals (event_id, action, remarks) VALUES (?, 'submitted', 'Resubmitted for approval')", [eventId]);
    await notifyAdmins({
      title: 'Event Submitted for Approval',
      message: `"${event.title}" is waiting for admin review.`,
      type: 'event',
      link: '/admin/dashboard?tab=events',
    });
  }

  if (status === 'cancelled') {
    const attendees = await query("SELECT DISTINCT user_id FROM bookings WHERE event_id = ? AND booking_status = 'confirmed'", [eventId]);
    await Promise.all(
      attendees.map((a) =>
        createNotification({
          userId: a.user_id,
          title: 'Event Cancelled',
          message: `"${event.title}" has been cancelled by the organizer. Contact support for refund options.`,
          type: 'warning',
          link: '/dashboard',
        })
      )
    );
  }

  emitEventUpdate(eventId, 'event:status', { eventId, status });
  await logAudit({ userId: req.user.id, action: 'EVENT_STATUS_CHANGE', entityType: 'event', entityId: eventId, details: { status }, req });

  return sendSuccess(res, { message: `Event status updated to ${status}`, data: { status } });
}

export async function deleteEvent(req, res) {
  const eventId = Number(req.params.id);
  const rows = await query('SELECT * FROM events WHERE id = ? LIMIT 1', [eventId]);
  if (!rows.length) throw notFound('Event not found');
  const event = rows[0];

  if (req.user.role !== 'super_admin' && event.organizer_id !== req.user.id) {
    throw forbidden();
  }

  const bookingCount = await query("SELECT COUNT(*) AS cnt FROM bookings WHERE event_id = ? AND booking_status = 'confirmed'", [eventId]);
  if (bookingCount[0].cnt > 0 && req.user.role !== 'super_admin') {
    throw conflict('Cannot delete an event with confirmed bookings. Cancel it instead.');
  }

  await query('DELETE FROM events WHERE id = ?', [eventId]);
  await logAudit({ userId: req.user.id, action: 'EVENT_DELETE', entityType: 'event', entityId: eventId, details: { title: event.title }, req });
  return sendSuccess(res, { message: 'Event deleted successfully' });
}

export async function duplicateEvent(req, res) {
  const eventId = Number(req.params.id);
  const rows = await query('SELECT * FROM events WHERE id = ? LIMIT 1', [eventId]);
  if (!rows.length) throw notFound('Event not found');
  const src = rows[0];
  if (req.user.role !== 'super_admin' && src.organizer_id !== req.user.id) throw forbidden();

  const newTitle = `${src.title} (Copy)`;
  const newSlug = uniqueSlug(newTitle);

  const newEventId = await withTransaction(async (conn) => {
    const [resInsert] = await conn.execute(
      `INSERT INTO events (
        organizer_id, category_id, title, slug, short_description, description, banner_url,
        event_date, end_date, start_time, end_time, venue_name, address, city, country, maps_url,
        contact_name, contact_email, contact_phone, capacity, has_seating, seat_rows, seat_cols,
        terms_and_conditions, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        req.user.id,
        src.category_id,
        newTitle,
        newSlug,
        src.short_description,
        src.description,
        src.banner_url,
        src.event_date,
        src.end_date,
        src.start_time,
        src.end_time,
        src.venue_name,
        src.address,
        src.city,
        src.country,
        src.maps_url,
        src.contact_name,
        src.contact_email,
        src.contact_phone,
        src.capacity,
        src.has_seating,
        src.seat_rows,
        src.seat_cols,
        src.terms_and_conditions,
      ]
    );
    const id = resInsert.insertId;
    const [tts] = await conn.execute('SELECT * FROM ticket_types WHERE event_id = ?', [eventId]);
    const newTts = [];
    for (const tt of tts) {
      const [ttRes] = await conn.execute(
        `INSERT INTO ticket_types (event_id, name, description, price, quantity, available_quantity, max_per_order, color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, tt.name, tt.description, tt.price, tt.quantity, tt.quantity, tt.max_per_order, tt.color]
      );
      newTts.push({ id: ttRes.insertId, name: tt.name, price: tt.price });
    }
    if (src.has_seating) {
      await generateSeatsForEvent(conn, { eventId: id, rows: src.seat_rows || 6, cols: src.seat_cols || 10, ticketTypes: newTts });
    }
    return id;
  });

  return sendSuccess(res, { status: 201, message: 'Event duplicated as draft', data: { id: newEventId, slug: newSlug } });
}

export async function uploadEventBanner(req, res) {
  if (!req.file) throw badRequest('Please upload a banner image');
  const url = `/uploads/events/${req.file.filename}`;
  return sendSuccess(res, { message: 'Image uploaded', data: { url } });
}
