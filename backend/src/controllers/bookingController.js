import { query, withTransaction } from '../config/db.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { generateBookingRef, generateTicketCode, generateToken, toMysqlDateTime } from '../utils/helpers.js';
import { calculatePricing, createTransactionReference, createSandboxIntent, verifySandboxSignature } from '../services/paymentService.js';
import { buildSignedQrPayload, generateQrDataUrl } from '../services/qrService.js';
import { releaseExpiredReservations } from '../services/seatService.js';
import { createNotification } from '../services/notificationService.js';
import { sendEmail, emailTemplates } from '../services/emailService.js';
import { emitEventUpdate, emitToOrganizer, emitToAdmins } from '../sockets/index.js';
import { logAudit } from '../services/auditService.js';

async function getPlatformFeeSettings() {
  const rows = await query("SELECT setting_key, setting_value FROM platform_settings WHERE setting_key IN ('commission_percent','tax_percent','currency')");
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return {
    feePercent: map.commission_percent !== undefined ? Number(map.commission_percent) : 2.5,
    taxPercent: map.tax_percent !== undefined ? Number(map.tax_percent) : 0,
    currency: map.currency || 'PKR',
  };
}

/**
 * Generates unique QR ticket records inside an active DB transaction.
 */
async function issueTicketsForBooking(conn, bookingId) {
  const [existing] = await conn.execute('SELECT COUNT(*) AS cnt FROM tickets WHERE booking_id = ?', [bookingId]);
  if (existing[0].cnt > 0) return existing[0].cnt;

  const [bRows] = await conn.execute('SELECT * FROM bookings WHERE id = ? LIMIT 1', [bookingId]);
  const booking = bRows[0];
  const [items] = await conn.execute('SELECT * FROM booking_items WHERE booking_id = ?', [bookingId]);

  let issued = 0;
  for (const item of items) {
    for (let i = 0; i < item.quantity; i++) {
      const ticketCode = generateTicketCode();
      const verificationToken = generateToken(20);
      const qrPayload = buildSignedQrPayload(ticketCode, verificationToken, booking.event_id);
      const qrDataUrl = await generateQrDataUrl(qrPayload);

      await conn.execute(
        `INSERT INTO tickets (
          ticket_code, verification_token, booking_id, booking_item_id, event_id, user_id,
          ticket_type_id, seat_id, attendee_name, attendee_email, qr_payload, qr_data_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid')`,
        [
          ticketCode,
          verificationToken,
          booking.id,
          item.id,
          booking.event_id,
          booking.user_id,
          item.ticket_type_id,
          item.seat_id || null,
          booking.attendee_name,
          booking.attendee_email,
          qrPayload,
          qrDataUrl,
        ]
      );
      issued++;
    }
  }
  return issued;
}

export async function validateCoupon(req, res) {
  const { code, event_id, subtotal } = req.query;
  if (!code) throw badRequest('Coupon code is required');

  const rows = await query(
    `SELECT * FROM coupons
     WHERE UPPER(code) = UPPER(?) AND is_active = 1
       AND (valid_from IS NULL OR valid_from <= NOW())
       AND (valid_until IS NULL OR valid_until >= NOW())
     LIMIT 1`,
    [String(code).trim()]
  );
  if (!rows.length) throw badRequest('Invalid or expired coupon code');
  const coupon = rows[0];
  if (coupon.event_id && event_id && Number(coupon.event_id) !== Number(event_id)) {
    throw badRequest('This coupon does not apply to the selected event');
  }
  if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
    throw badRequest('Coupon usage limit has been reached');
  }
  const amount = Number(subtotal || 0);
  if (amount < Number(coupon.min_order_amount)) {
    throw badRequest(`Minimum order amount for this coupon is PKR ${coupon.min_order_amount}`);
  }
  let discount = coupon.discount_type === 'percentage' ? (amount * Number(coupon.discount_value)) / 100 : Number(coupon.discount_value);
  if (coupon.max_discount_amount) discount = Math.min(discount, Number(coupon.max_discount_amount));
  discount = Math.min(amount, Math.round(discount * 100) / 100);

  return sendSuccess(res, {
    data: {
      coupon: {
        id: coupon.id,
        code: coupon.code,
        description: coupon.description,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        discount_amount: discount,
      },
    },
  });
}

export async function createBooking(req, res) {
  const { event_id, attendee_name, attendee_email, attendee_phone, payment_method, coupon_code, items, seat_ids, notes } = req.body;
  const userId = req.user.id;

  await releaseExpiredReservations(event_id);
  const feeCfg = await getPlatformFeeSettings();

  const result = await withTransaction(async (conn) => {
    const [events] = await conn.execute('SELECT * FROM events WHERE id = ? FOR UPDATE', [event_id]);
    if (!events.length) throw notFound('Event not found');
    const event = events[0];
    if (event.status !== 'published') throw conflict('Tickets are not currently available for this event');

    const lineItems = [];
    let subtotal = 0;
    let totalQty = 0;

    if (event.has_seating && seat_ids && seat_ids.length > 0) {
      const ph = seat_ids.map(() => '?').join(',');
      const [seats] = await conn.execute(
        `SELECT s.*, tt.id AS tt_id, tt.available_quantity
         FROM seats s
         LEFT JOIN ticket_types tt ON tt.id = s.ticket_type_id
         WHERE s.event_id = ? AND s.id IN (${ph}) FOR UPDATE`,
        [event_id, ...seat_ids]
      );
      if (seats.length !== seat_ids.length) throw badRequest('One or more selected seats are invalid');

      for (const s of seats) {
        if (s.status === 'booked') throw conflict(`Seat ${s.seat_code} has already been booked`);
        if (s.status === 'disabled') throw conflict(`Seat ${s.seat_code} is disabled`);
        if (s.status === 'reserved') {
          const [mine] = await conn.execute(
            `SELECT id FROM seat_reservations WHERE seat_id = ? AND user_id = ? AND status = 'active' AND expires_at > NOW() LIMIT 1`,
            [s.id, userId]
          );
          if (!mine.length) throw conflict(`Seat ${s.seat_code} is currently held by another user`);
        }

        // Fallback ticket type if seat doesn't link to one
        let ttId = s.ticket_type_id;
        if (!ttId) {
          const [fallbackTt] = await conn.execute('SELECT id FROM ticket_types WHERE event_id = ? LIMIT 1', [event_id]);
          ttId = fallbackTt[0]?.id;
        }
        if (!ttId) throw conflict('No ticket category configured for selected seat');

        // Decrement ticket availability atomically
        const [dec] = await conn.execute(
          'UPDATE ticket_types SET available_quantity = available_quantity - 1 WHERE id = ? AND available_quantity >= 1',
          [ttId]
        );
        if (dec.affectedRows === 0) throw conflict(`No remaining inventory for seat ${s.seat_code}`);

        const unitPrice = Number(s.price);
        subtotal += unitPrice;
        totalQty += 1;
        lineItems.push({ ticket_type_id: ttId, seat_id: s.id, unit_price: unitPrice, quantity: 1, line_total: unitPrice });
      }

      // Immediately lock selected seats as booked inside transaction
      await conn.execute(`UPDATE seats SET status = 'booked' WHERE event_id = ? AND id IN (${ph})`, [event_id, ...seat_ids]);
    } else {
      if (!items || items.length === 0) throw badRequest('Please select at least one ticket');
      for (const item of items) {
        const [tts] = await conn.execute(
          'SELECT * FROM ticket_types WHERE id = ? AND event_id = ? AND is_active = 1 FOR UPDATE',
          [item.ticket_type_id, event_id]
        );
        if (!tts.length) throw badRequest('Invalid ticket category selected');
        const tt = tts[0];
        if (item.quantity > tt.max_per_order) {
          throw badRequest(`Maximum ${tt.max_per_order} tickets allowed per order for ${tt.name}`);
        }
        if (tt.available_quantity < item.quantity) {
          throw conflict(`Only ${tt.available_quantity} ticket(s) left for ${tt.name}`);
        }

        await conn.execute(
          'UPDATE ticket_types SET available_quantity = available_quantity - ? WHERE id = ?',
          [item.quantity, tt.id]
        );

        const unitPrice = Number(tt.price);
        const lineTotal = unitPrice * item.quantity;
        subtotal += lineTotal;
        totalQty += item.quantity;
        lineItems.push({ ticket_type_id: tt.id, seat_id: null, unit_price: unitPrice, quantity: item.quantity, line_total: lineTotal });
      }
    }

    // Apply optional coupon strictly on backend
    let couponId = null;
    let discountAmount = 0;
    if (coupon_code && String(coupon_code).trim()) {
      const [cRows] = await conn.execute(
        `SELECT * FROM coupons
         WHERE UPPER(code) = UPPER(?) AND is_active = 1
           AND (valid_from IS NULL OR valid_from <= NOW())
           AND (valid_until IS NULL OR valid_until >= NOW())
         FOR UPDATE`,
        [String(coupon_code).trim()]
      );
      if (!cRows.length) throw badRequest('Coupon code is invalid or expired');
      const coupon = cRows[0];
      if (coupon.event_id && Number(coupon.event_id) !== Number(event_id)) {
        throw badRequest('Coupon is not valid for this event');
      }
      if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
        throw conflict('Coupon has reached its usage limit');
      }
      if (subtotal < Number(coupon.min_order_amount)) {
        throw badRequest(`Order must be at least PKR ${coupon.min_order_amount} to use this coupon`);
      }
      discountAmount =
        coupon.discount_type === 'percentage'
          ? (subtotal * Number(coupon.discount_value)) / 100
          : Number(coupon.discount_value);
      if (coupon.max_discount_amount) discountAmount = Math.min(discountAmount, Number(coupon.max_discount_amount));
      couponId = coupon.id;
    }

    const pricing = calculatePricing(subtotal, discountAmount, feeCfg.feePercent, feeCfg.taxPercent);
    const isFreeOrder = pricing.totalAmount === 0;
    const effectiveMethod = isFreeOrder ? 'free' : payment_method === 'manual_cash' ? 'manual_cash' : 'test_sandbox';
    const bookingRef = generateBookingRef();
    const initialPaymentStatus = isFreeOrder ? 'paid' : 'pending';
    const initialBookingStatus = isFreeOrder ? 'confirmed' : 'pending';

    const [bRes] = await conn.execute(
      `INSERT INTO bookings (
        booking_reference, user_id, event_id, coupon_id, attendee_name, attendee_email, attendee_phone,
        total_quantity, subtotal, discount_amount, service_fee, tax_amount, total_amount, currency,
        payment_method, payment_status, booking_status, expires_at, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingRef,
        userId,
        event_id,
        couponId,
        attendee_name,
        attendee_email,
        attendee_phone || null,
        totalQty,
        pricing.subtotal,
        pricing.discountAmount,
        pricing.serviceFee,
        pricing.taxAmount,
        pricing.totalAmount,
        feeCfg.currency,
        effectiveMethod,
        initialPaymentStatus,
        initialBookingStatus,
        isFreeOrder ? null : toMysqlDateTime(new Date(Date.now() + 15 * 60 * 1000)),
        notes || null,
      ]
    );
    const bookingId = bRes.insertId;

    for (const li of lineItems) {
      await conn.execute(
        `INSERT INTO booking_items (booking_id, ticket_type_id, seat_id, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [bookingId, li.ticket_type_id, li.seat_id, li.unit_price, li.quantity, li.line_total]
      );
      if (li.seat_id) {
        await conn.execute(
          `UPDATE seat_reservations SET status = 'converted', booking_id = ?
           WHERE seat_id = ? AND user_id = ? AND status = 'active'`,
          [bookingId, li.seat_id, userId]
        );
      }
    }

    if (couponId) {
      await conn.execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [couponId]);
      await conn.execute(
        'INSERT INTO coupon_redemptions (coupon_id, user_id, booking_id, discount_applied) VALUES (?, ?, ?, ?)',
        [couponId, userId, bookingId, pricing.discountAmount]
      );
    }

    const txRef = createTransactionReference(effectiveMethod);
    let paymentIntent = null;
    if (effectiveMethod === 'test_sandbox') {
      paymentIntent = createSandboxIntent({
        bookingId,
        bookingRef,
        amount: pricing.totalAmount,
        currency: feeCfg.currency,
        transactionRef: txRef,
      });
    }

    await conn.execute(
      `INSERT INTO payments (booking_id, user_id, provider, transaction_reference, amount, currency, status, verification_signature, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingId,
        userId,
        effectiveMethod,
        txRef,
        pricing.totalAmount,
        feeCfg.currency,
        initialPaymentStatus,
        paymentIntent?.verificationSignature || null,
        isFreeOrder ? toMysqlDateTime() : null,
      ]
    );

    if (isFreeOrder) {
      await issueTicketsForBooking(conn, bookingId);
    }

    return {
      bookingId,
      bookingRef,
      event,
      pricing,
      effectiveMethod,
      bookingStatus: initialBookingStatus,
      paymentStatus: initialPaymentStatus,
      txRef,
      paymentIntent,
      totalQty,
      currency: feeCfg.currency,
    };
  });

  emitEventUpdate(event_id, 'availability:updated', { eventId: event_id });
  if (result.bookingStatus === 'confirmed') {
    await createNotification({
      userId,
      title: 'Booking Confirmed!',
      message: `Your free pass (${result.bookingRef}) for "${result.event.title}" is ready.`,
      type: 'booking',
      link: `/bookings/${result.bookingId}`,
    });
    emitToOrganizer(result.event.organizer_id, 'sales:updated', { eventId: event_id, bookingRef: result.bookingRef, amount: 0, quantity: result.totalQty });
  }

  return sendSuccess(res, {
    status: 201,
    message: result.bookingStatus === 'confirmed' ? 'Booking confirmed! Tickets issued.' : 'Booking created. Complete payment to receive QR tickets.',
    data: {
      booking_id: result.bookingId,
      booking_reference: result.bookingRef,
      booking_status: result.bookingStatus,
      payment_status: result.paymentStatus,
      payment_method: result.effectiveMethod,
      pricing: result.pricing,
      currency: result.currency,
      payment_intent: result.paymentIntent,
    },
  });
}

/**
 * Trusted backend confirmation for Test/Sandbox payment simulator.
 * Verifies HMAC signature generated by the server when the booking was created.
 */
export async function confirmSandboxPayment(req, res) {
  const { booking_id, transaction_reference, verification_signature, simulate_outcome, idempotency_key } = req.body;
  const userId = req.user.id;

  const outcome = await withTransaction(async (conn) => {
    const [bRows] = await conn.execute('SELECT * FROM bookings WHERE id = ? FOR UPDATE', [booking_id]);
    if (!bRows.length) throw notFound('Booking not found');
    const booking = bRows[0];

    if (booking.user_id !== userId && req.user.role !== 'super_admin') throw forbidden();
    if (booking.booking_status === 'cancelled') throw conflict('Cannot pay for a cancelled booking');
    if (booking.payment_status === 'paid') {
      return { alreadyPaid: true, booking };
    }

    const [pRows] = await conn.execute(
      'SELECT * FROM payments WHERE booking_id = ? AND transaction_reference = ? FOR UPDATE',
      [booking_id, transaction_reference]
    );
    if (!pRows.length) throw badRequest('Payment transaction record not found');
    const payment = pRows[0];

    const validSig = verifySandboxSignature({
      bookingId: booking.id,
      bookingRef: booking.booking_reference,
      amount: booking.total_amount,
      currency: booking.currency,
      transactionRef: transaction_reference,
      signature: verification_signature,
    });
    if (!validSig) throw forbidden('Payment verification signature mismatch');

    if (simulate_outcome === 'failed') {
      await conn.execute("UPDATE payments SET status = 'failed', provider_response = ? WHERE id = ?", [
        JSON.stringify({ mode: 'test_sandbox', outcome: 'failed', at: new Date().toISOString() }),
        payment.id,
      ]);
      await conn.execute("UPDATE bookings SET payment_status = 'failed' WHERE id = ?", [booking.id]);
      return { failed: true, booking };
    }

    await conn.execute(
      `UPDATE payments SET status = 'paid', idempotency_key = COALESCE(?, idempotency_key),
                          provider_response = ?, paid_at = NOW()
       WHERE id = ?`,
      [
        idempotency_key || `sbx-${payment.id}`,
        JSON.stringify({ mode: 'test_sandbox', outcome: 'paid', verified_by_hmac: true, at: new Date().toISOString() }),
        payment.id,
      ]
    );

    await conn.execute(
      "UPDATE bookings SET payment_status = 'paid', booking_status = 'confirmed', expires_at = NULL WHERE id = ?",
      [booking.id]
    );

    const ticketsIssued = await issueTicketsForBooking(conn, booking.id);
    const [events] = await conn.execute('SELECT id, title, organizer_id FROM events WHERE id = ? LIMIT 1', [booking.event_id]);

    return { failed: false, alreadyPaid: false, booking, event: events[0], ticketsIssued };
  });

  if (outcome.failed) {
    return sendSuccess(res, { message: 'Sandbox payment simulated as failed. You can retry payment.', data: { payment_status: 'failed' } });
  }

  if (!outcome.alreadyPaid && outcome.event) {
    await Promise.all([
      createNotification({
        userId: outcome.booking.user_id,
        title: 'Payment Verified & Tickets Ready!',
        message: `Booking ${outcome.booking.booking_reference} for "${outcome.event.title}" is confirmed with ${outcome.ticketsIssued} QR ticket(s).`,
        type: 'booking',
        link: `/bookings/${outcome.booking.id}`,
      }),
      createNotification({
        userId: outcome.event.organizer_id,
        title: 'New Ticket Sale!',
        message: `${outcome.booking.total_quantity} ticket(s) sold for "${outcome.event.title}" (${outcome.booking.currency} ${Number(outcome.booking.total_amount).toLocaleString()}).`,
        type: 'success',
        link: '/organizer/dashboard?tab=attendees',
      }),
      sendEmail({
        to: outcome.booking.attendee_email,
        ...emailTemplates.bookingConfirmed(outcome.booking.attendee_name, outcome.booking, outcome.event.title),
      }),
    ]);

    emitToOrganizer(outcome.event.organizer_id, 'sales:updated', {
      eventId: outcome.event.id,
      bookingRef: outcome.booking.booking_reference,
      amount: Number(outcome.booking.total_amount),
      quantity: outcome.booking.total_quantity,
    });
    emitToAdmins('sales:updated', {
      eventId: outcome.event.id,
      bookingRef: outcome.booking.booking_reference,
      amount: Number(outcome.booking.total_amount),
    });
    emitEventUpdate(outcome.event.id, 'availability:updated', { eventId: outcome.event.id });
  }

  return sendSuccess(res, {
    message: 'Payment verified and QR tickets issued!',
    data: { booking_id: outcome.booking.id, booking_reference: outcome.booking.booking_reference, payment_status: 'paid', booking_status: 'confirmed' },
  });
}

export async function confirmManualCashPayment(req, res) {
  const bookingId = Number(req.params.id);
  const outcome = await withTransaction(async (conn) => {
    const [bRows] = await conn.execute(
      `SELECT b.*, e.organizer_id, e.title AS event_title FROM bookings b
       INNER JOIN events e ON e.id = b.event_id WHERE b.id = ? FOR UPDATE`,
      [bookingId]
    );
    if (!bRows.length) throw notFound('Booking not found');
    const b = bRows[0];
    if (req.user.role !== 'super_admin' && b.organizer_id !== req.user.id) throw forbidden();
    if (b.payment_status === 'paid') return { alreadyPaid: true, b };

    await conn.execute("UPDATE payments SET status = 'paid', paid_at = NOW() WHERE booking_id = ?", [bookingId]);
    await conn.execute("UPDATE bookings SET payment_status = 'paid', booking_status = 'confirmed' WHERE id = ?", [bookingId]);
    await issueTicketsForBooking(conn, bookingId);
    return { alreadyPaid: false, b };
  });

  if (!outcome.alreadyPaid) {
    await createNotification({
      userId: outcome.b.user_id,
      title: 'Cash Payment Confirmed',
      message: `Your booking ${outcome.b.booking_reference} for "${outcome.b.event_title}" is now confirmed.`,
      type: 'booking',
      link: `/bookings/${outcome.b.id}`,
    });
    await logAudit({ userId: req.user.id, action: 'MANUAL_PAYMENT_CONFIRMED', entityType: 'booking', entityId: bookingId, req });
  }
  return sendSuccess(res, { message: 'Cash payment confirmed and tickets issued' });
}

export async function getMyBookings(req, res) {
  const rows = await query(
    `SELECT b.*, e.title AS event_title, e.slug AS event_slug, e.banner_url, e.event_date,
            e.start_time, e.end_time, e.venue_name, e.city, e.status AS event_status,
            (SELECT COUNT(*) FROM tickets t WHERE t.booking_id = b.id) AS tickets_count,
            (SELECT COUNT(*) FROM reviews r WHERE r.event_id = b.event_id AND r.user_id = b.user_id) AS has_reviewed
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  return sendSuccess(res, { data: { bookings: rows } });
}

export async function getBookingById(req, res) {
  const bookingId = Number(req.params.id);
  const rows = await query(
    `SELECT b.*, e.title AS event_title, e.slug AS event_slug, e.banner_url, e.event_date, e.end_date,
            e.start_time, e.end_time, e.venue_name, e.address, e.city, e.organizer_id, e.status AS event_status
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.id = ? LIMIT 1`,
    [bookingId]
  );
  if (!rows.length) throw notFound('Booking not found');
  const booking = rows[0];

  const isAllowed =
    booking.user_id === req.user.id ||
    req.user.role === 'super_admin' ||
    booking.organizer_id === req.user.id;
  if (!isAllowed) throw forbidden();

  const [items, tickets, payments, refunds] = await Promise.all([
    query(
      `SELECT bi.*, tt.name AS ticket_type_name, s.seat_code, s.section
       FROM booking_items bi
       INNER JOIN ticket_types tt ON tt.id = bi.ticket_type_id
       LEFT JOIN seats s ON s.id = bi.seat_id
       WHERE bi.booking_id = ?`,
      [bookingId]
    ),
    query(
      `SELECT t.*, tt.name AS ticket_type_name, s.seat_code
       FROM tickets t
       INNER JOIN ticket_types tt ON tt.id = t.ticket_type_id
       LEFT JOIN seats s ON s.id = t.seat_id
       WHERE t.booking_id = ?`,
      [bookingId]
    ),
    query('SELECT id, provider, transaction_reference, amount, currency, status, verification_signature, paid_at, created_at FROM payments WHERE booking_id = ?', [bookingId]),
    query('SELECT * FROM refunds WHERE booking_id = ? ORDER BY created_at DESC', [bookingId]),
  ]);

  return sendSuccess(res, {
    data: {
      booking: { ...booking, items, tickets, payments, refunds },
    },
  });
}

export async function cancelBooking(req, res) {
  const bookingId = Number(req.params.id);
  const reason = String(req.body?.reason || 'Cancelled by attendee').slice(0, 500);
  const requestRefund = Boolean(req.body?.request_refund);

  const info = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT b.*, e.title AS event_title, e.event_date, e.organizer_id
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE b.id = ? FOR UPDATE`,
      [bookingId]
    );
    if (!rows.length) throw notFound('Booking not found');
    const b = rows[0];
    if (b.user_id !== req.user.id && req.user.role !== 'super_admin' && b.organizer_id !== req.user.id) {
      throw forbidden();
    }
    if (b.booking_status === 'cancelled') throw conflict('Booking is already cancelled');

    const [usedTickets] = await conn.execute("SELECT COUNT(*) AS cnt FROM tickets WHERE booking_id = ? AND status = 'used'", [bookingId]);
    if (usedTickets[0].cnt > 0) throw conflict('Cannot cancel a booking after tickets have already been checked in');

    // Restore inventory
    const [items] = await conn.execute('SELECT * FROM booking_items WHERE booking_id = ?', [bookingId]);
    for (const item of items) {
      await conn.execute('UPDATE ticket_types SET available_quantity = LEAST(quantity, available_quantity + ?) WHERE id = ?', [
        item.quantity,
        item.ticket_type_id,
      ]);
      if (item.seat_id) {
        await conn.execute("UPDATE seats SET status = 'available' WHERE id = ?", [item.seat_id]);
      }
    }

    await conn.execute("UPDATE tickets SET status = 'cancelled' WHERE booking_id = ?", [bookingId]);
    const newStatus = requestRefund && b.payment_status === 'paid' && b.total_amount > 0 ? 'refund_requested' : 'cancelled';
    await conn.execute(
      "UPDATE bookings SET booking_status = ?, cancellation_reason = ?, cancelled_at = NOW() WHERE id = ?",
      [newStatus, reason, bookingId]
    );

    if (newStatus === 'refund_requested') {
      const [pay] = await conn.execute("SELECT id FROM payments WHERE booking_id = ? AND status = 'paid' LIMIT 1", [bookingId]);
      await conn.execute(
        `INSERT INTO refunds (booking_id, payment_id, user_id, amount, reason, status)
         VALUES (?, ?, ?, ?, ?, 'requested')`,
        [bookingId, pay[0]?.id || null, b.user_id, b.total_amount, reason]
      );
    }

    return { b, newStatus };
  });

  emitEventUpdate(info.b.event_id, 'availability:updated', { eventId: info.b.event_id });
  await Promise.all([
    createNotification({
      userId: info.b.user_id,
      title: info.newStatus === 'refund_requested' ? 'Cancellation & Refund Requested' : 'Booking Cancelled',
      message: `Booking ${info.b.booking_reference} for "${info.b.event_title}" has been ${info.newStatus.replace('_', ' ')}.`,
      type: 'warning',
      link: `/bookings/${bookingId}`,
    }),
    sendEmail({
      to: info.b.attendee_email,
      ...emailTemplates.bookingCancelled(info.b.attendee_name, info.b.booking_reference, info.b.event_title),
    }),
  ]);

  return sendSuccess(res, {
    message: info.newStatus === 'refund_requested' ? 'Booking cancelled and refund request submitted' : 'Booking cancelled successfully',
    data: { booking_status: info.newStatus },
  });
}
