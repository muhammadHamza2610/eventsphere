import { query } from '../config/db.js';

/**
 * Releases any expired seat reservations so seats return to 'available'.
 */
export async function releaseExpiredReservations(eventId = null) {
  const params = [];
  let eventFilter = '';
  if (eventId) {
    eventFilter = 'AND sr.event_id = ?';
    params.push(eventId);
  }
  await query(
    `UPDATE seats s
     INNER JOIN seat_reservations sr ON sr.seat_id = s.id
     SET s.status = 'available', sr.status = 'expired'
     WHERE sr.status = 'active'
       AND sr.expires_at < NOW()
       AND s.status = 'reserved'
       ${eventFilter}`,
    params
  );
}

/**
 * Generates a structured seat grid for an event (rows A..Z, cols 1..N).
 * Rows A-B default to VIP pricing (if VIP ticket type exists).
 */
export async function generateSeatsForEvent(conn, { eventId, rows = 6, cols = 10, ticketTypes = [] }) {
  const rowCount = Math.min(20, Math.max(1, Number(rows)));
  const colCount = Math.min(24, Math.max(2, Number(cols)));

  const vipType = ticketTypes.find((t) => /vip/i.test(t.name)) || ticketTypes[ticketTypes.length - 1] || null;
  const stdType = ticketTypes.find((t) => /standard|general/i.test(t.name)) || ticketTypes[0] || null;

  const values = [];
  for (let r = 0; r < rowCount; r++) {
    const rowLabel = String.fromCharCode(65 + r);
    const isVip = r < Math.min(2, rowCount) && vipType && stdType && vipType.id !== stdType.id;
    const chosenType = isVip ? vipType : stdType;
    const section = isVip ? 'VIP Floor' : r < Math.ceil(rowCount * 0.65) ? 'Orchestra' : 'Balcony';
    const seatType = isVip ? 'vip' : 'standard';

    for (let c = 1; c <= colCount; c++) {
      const seatCode = `${rowLabel}${c}`;
      values.push([
        eventId,
        chosenType ? chosenType.id : null,
        section,
        rowLabel,
        c,
        seatCode,
        seatType,
        chosenType ? Number(chosenType.price) : 0,
        'available',
      ]);
    }
  }

  if (values.length) {
    const placeholders = values.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    await conn.execute(
      `INSERT IGNORE INTO seats (event_id, ticket_type_id, section, row_label, seat_number, seat_code, seat_type, price, status)
       VALUES ${placeholders}`,
      values.flat()
    );
  }
  return values.length;
}
