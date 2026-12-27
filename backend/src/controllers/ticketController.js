import { query, withTransaction } from '../config/db.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { parseQrInput } from '../services/qrService.js';
import { generateTicketPdfBuffer } from '../services/pdfService.js';
import { emitEventOps, emitToOrganizer } from '../sockets/index.js';

async function checkEventScanAuth(user, eventId) {
  if (user.role === 'super_admin') return true;
  if (user.role === 'organizer') {
    const rows = await query('SELECT id FROM events WHERE id = ? AND organizer_id = ? LIMIT 1', [eventId, user.id]);
    return rows.length > 0;
  }
  if (user.role === 'staff') {
    const rows = await query(
      'SELECT id FROM staff_event_assignments WHERE event_id = ? AND staff_user_id = ? AND is_active = 1 LIMIT 1',
      [eventId, user.id]
    );
    return rows.length > 0;
  }
  return false;
}

export async function getTicketById(req, res) {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT t.*, b.booking_reference, b.currency, b.booking_status, b.payment_status,
            e.title AS event_title, e.event_date, e.start_time, e.end_time, e.venue_name,
            e.address, e.city, e.banner_url, e.organizer_id,
            tt.name AS ticket_type_name, tt.price AS unit_price,
            s.seat_code, s.section
     FROM tickets t
     INNER JOIN bookings b ON b.id = t.booking_id
     INNER JOIN events e ON e.id = t.event_id
     INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
     LEFT JOIN seats s ON s.id = t.seat_id
     WHERE t.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw notFound('Ticket not found');
  const ticket = rows[0];

  const canView =
    ticket.user_id === req.user.id ||
    req.user.role === 'super_admin' ||
    ticket.organizer_id === req.user.id ||
    (req.user.role === 'staff' && (await checkEventScanAuth(req.user, ticket.event_id)));
  if (!canView) throw forbidden();

  return sendSuccess(res, { data: { ticket } });
}

export async function downloadTicketPdf(req, res) {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT t.*, b.booking_reference, b.currency,
            e.title AS event_title, e.event_date, e.start_time, e.end_time, e.venue_name,
            e.address, e.city, e.organizer_id,
            tt.name AS ticket_type_name, tt.price AS unit_price,
            s.seat_code, s.section
     FROM tickets t
     INNER JOIN bookings b ON b.id = t.booking_id
     INNER JOIN events e ON e.id = t.event_id
     INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
     LEFT JOIN seats s ON s.id = t.seat_id
     WHERE t.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw notFound('Ticket not found');
  const ticket = rows[0];
  if (ticket.user_id !== req.user.id && req.user.role !== 'super_admin' && ticket.organizer_id !== req.user.id) {
    throw forbidden();
  }

  const pdfBuffer = await generateTicketPdfBuffer(ticket);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="EventSphere-${ticket.ticket_code}.pdf"`);
  res.setHeader('Content-Length', pdfBuffer.length);
  return res.send(pdfBuffer);
}

export async function getScannerEvents(req, res) {
  let events;
  if (req.user.role === 'super_admin') {
    events = await query(
      `SELECT e.id, e.title, e.event_date, e.start_time, e.venue_name, e.city, e.status,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')) AS total_tickets,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'used') AS checked_in_count
       FROM events e
       WHERE e.status IN ('published','completed')
       ORDER BY e.event_date ASC`
    );
  } else if (req.user.role === 'organizer') {
    events = await query(
      `SELECT e.id, e.title, e.event_date, e.start_time, e.venue_name, e.city, e.status,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')) AS total_tickets,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'used') AS checked_in_count
       FROM events e
       WHERE e.organizer_id = ?
       ORDER BY e.event_date ASC`,
      [req.user.id]
    );
  } else {
    events = await query(
      `SELECT e.id, e.title, e.event_date, e.start_time, e.venue_name, e.city, e.status, sa.gate_name,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')) AS total_tickets,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'used') AS checked_in_count
       FROM staff_event_assignments sa
       INNER JOIN events e ON e.id = sa.event_id
       WHERE sa.staff_user_id = ? AND sa.is_active = 1
       ORDER BY e.event_date ASC`,
      [req.user.id]
    );
  }
  return sendSuccess(res, { data: { events } });
}

export async function getRecentCheckIns(req, res) {
  const eventId = Number(req.params.eventId);
  if (!(await checkEventScanAuth(req.user, eventId))) throw forbidden('Not assigned to this event');

  const rows = await query(
    `SELECT ci.id, ci.scan_method, ci.gate_name, ci.checked_in_at,
            t.ticket_code, t.attendee_name, t.attendee_email,
            tt.name AS ticket_type_name, s.seat_code,
            u.full_name AS staff_name
     FROM check_ins ci
     INNER JOIN tickets t ON t.id = ci.ticket_id
     INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
     LEFT JOIN seats s ON s.id = t.seat_id
     INNER JOIN users u ON u.id = ci.staff_user_id
     WHERE ci.event_id = ?
     ORDER BY ci.checked_in_at DESC
     LIMIT 30`,
    [eventId]
  );

  const stats = await query(
    `SELECT
       COUNT(*) AS total_tickets,
       SUM(CASE WHEN status = 'used' THEN 1 ELSE 0 END) AS checked_in,
       SUM(CASE WHEN status = 'valid' THEN 1 ELSE 0 END) AS remaining
     FROM tickets WHERE event_id = ? AND status IN ('valid','used')`,
    [eventId]
  );

  return sendSuccess(res, { data: { check_ins: rows, stats: stats[0] } });
}

export async function verifyTicket(req, res) {
  const { code, event_id } = req.body;
  if (!code) throw badRequest('Ticket code or QR payload is required');

  const parsed = parseQrInput(code);
  if (!parsed.ticketCode) {
    return sendSuccess(res, { data: { valid: false, status: 'invalid_format', message: 'Unrecognized QR ticket format' } });
  }
  if (!parsed.signatureValid) {
    return sendSuccess(res, { data: { valid: false, status: 'tampered', message: 'QR signature verification failed' } });
  }

  const rows = await query(
    `SELECT t.id, t.ticket_code, t.verification_token, t.event_id, t.attendee_name, t.attendee_email,
            t.status, t.checked_in_at, b.booking_reference, b.payment_status,
            e.title AS event_title, e.organizer_id, e.venue_name, e.event_date,
            tt.name AS ticket_type_name, s.seat_code
     FROM tickets t
     INNER JOIN bookings b ON b.id = t.booking_id
     INNER JOIN events e ON e.id = t.event_id
     INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
     LEFT JOIN seats s ON s.id = t.seat_id
     WHERE t.ticket_code = ? LIMIT 1`,
    [parsed.ticketCode]
  );

  if (!rows.length) {
    return sendSuccess(res, { data: { valid: false, status: 'not_found', message: 'Ticket not found in database' } });
  }

  const ticket = rows[0];
  if (parsed.verificationToken && parsed.verificationToken !== ticket.verification_token) {
    return sendSuccess(res, { data: { valid: false, status: 'invalid_token', message: 'Ticket verification token mismatch' } });
  }

  if (event_id && Number(event_id) !== Number(ticket.event_id)) {
    return sendSuccess(res, {
      data: { valid: false, status: 'wrong_event', message: `Ticket belongs to "${ticket.event_title}", not this event` },
    });
  }

  if (!(await checkEventScanAuth(req.user, ticket.event_id))) {
    throw forbidden('You are not authorized to verify tickets for this event');
  }

  const { verification_token: _secret, ...safeTicket } = ticket;
  if (ticket.status === 'used') {
    return sendSuccess(res, {
      data: {
        valid: false,
        status: 'already_used',
        message: `Ticket already checked in at ${new Date(ticket.checked_in_at).toLocaleString()}`,
        ticket: safeTicket,
      },
    });
  }
  if (ticket.status !== 'valid' || ticket.payment_status !== 'paid') {
    return sendSuccess(res, {
      data: { valid: false, status: ticket.status, message: `Ticket is ${ticket.status} / payment ${ticket.payment_status}`, ticket: safeTicket },
    });
  }

  return sendSuccess(res, {
    data: { valid: true, status: 'valid', message: 'Valid ticket — ready for check-in', ticket: safeTicket },
  });
}

/**
 * Atomic transactional check-in preventing simultaneous double check-ins across scanners.
 */
export async function checkInTicket(req, res) {
  const { code, event_id, gate_name = 'Main Gate' } = req.body;
  if (!code) throw badRequest('Ticket code or QR payload is required');

  const parsed = parseQrInput(code);
  if (!parsed.ticketCode || !parsed.signatureValid) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_QR',
      message: !parsed.signatureValid ? 'QR signature failed verification' : 'Invalid ticket code format',
    });
  }

  const result = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT t.*, b.booking_reference, b.payment_status,
              e.title AS event_title, e.organizer_id,
              tt.name AS ticket_type_name, s.seat_code
       FROM tickets t
       INNER JOIN bookings b ON b.id = t.booking_id
       INNER JOIN events e ON e.id = t.event_id
       INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
       LEFT JOIN seats s ON s.id = t.seat_id
       WHERE t.ticket_code = ? FOR UPDATE`,
      [parsed.ticketCode]
    );

    if (!rows.length) {
      return { ok: false, httpStatus: 404, status: 'not_found', message: 'Ticket not found' };
    }
    const ticket = rows[0];

    if (parsed.verificationToken && parsed.verificationToken !== ticket.verification_token) {
      return { ok: false, httpStatus: 400, status: 'invalid_token', message: 'Ticket token mismatch' };
    }
    if (event_id && Number(event_id) !== Number(ticket.event_id)) {
      return { ok: false, httpStatus: 400, status: 'wrong_event', message: `Ticket belongs to "${ticket.event_title}"` };
    }

    // Event-specific authorization inside check-in
    const authorized =
      req.user.role === 'super_admin' ||
      (req.user.role === 'organizer' && ticket.organizer_id === req.user.id);
    if (!authorized) {
      const [assign] = await conn.execute(
        'SELECT id FROM staff_event_assignments WHERE event_id = ? AND staff_user_id = ? AND is_active = 1 LIMIT 1',
        [ticket.event_id, req.user.id]
      );
      if (!assign.length) {
        throw forbidden('You are not assigned to scan tickets for this event');
      }
    }

    const { verification_token: _tok, qr_data_url: _img, qr_payload: _qp, ...safeTicket } = ticket;

    if (ticket.status === 'used') {
      return {
        ok: false,
        httpStatus: 409,
        status: 'already_used',
        message: `ALREADY USED — checked in at ${new Date(ticket.checked_in_at).toLocaleString()}`,
        ticket: safeTicket,
      };
    }

    if (ticket.status !== 'valid' || ticket.payment_status !== 'paid') {
      return {
        ok: false,
        httpStatus: 400,
        status: ticket.status,
        message: `Cannot check in: ticket is ${ticket.status} (payment: ${ticket.payment_status})`,
        ticket: safeTicket,
      };
    }

    // Atomic conditional update guarantees only ONE scanner succeeds even under concurrency
    const [upd] = await conn.execute(
      `UPDATE tickets SET status = 'used', checked_in_at = NOW(), checked_in_by = ?
       WHERE id = ? AND status = 'valid'`,
      [req.user.id, ticket.id]
    );
    if (upd.affectedRows === 0) {
      return { ok: false, httpStatus: 409, status: 'already_used', message: 'Ticket was just checked in by another scanner' };
    }

    await conn.execute(
      `INSERT INTO check_ins (ticket_id, event_id, staff_user_id, scan_method, gate_name, checked_in_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [ticket.id, ticket.event_id, req.user.id, parsed.method || 'manual_code', gate_name]
    );

    return { ok: true, status: 'checked_in', message: 'Check-in successful! Welcome.', ticket: { ...safeTicket, status: 'used', checked_in_at: new Date().toISOString() } };
  });

  if (!result.ok) {
    return res.status(result.httpStatus).json({
      success: false,
      code: result.status.toUpperCase(),
      message: result.message,
      data: result,
    });
  }

  emitEventOps(result.ticket.event_id, 'checkin:new', {
    eventId: result.ticket.event_id,
    ticket_code: result.ticket.ticket_code,
    attendee_name: result.ticket.attendee_name,
    ticket_type_name: result.ticket.ticket_type_name,
    seat_code: result.ticket.seat_code,
    gate_name,
    checked_in_at: result.ticket.checked_in_at,
  });
  emitToOrganizer(result.ticket.organizer_id, 'checkin:new', {
    eventId: result.ticket.event_id,
    ticket_code: result.ticket.ticket_code,
  });

  return sendSuccess(res, {
    message: result.message,
    data: { valid: true, status: 'checked_in', ticket: result.ticket },
  });
}
