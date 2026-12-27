import PDFDocument from 'pdfkit';
import { generateQrBuffer } from './qrService.js';

export async function generateTicketPdfBuffer(ticket) {
  const qrBuffer = await generateQrBuffer(ticket.qr_payload);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Outer ticket card
    const cardX = 40;
    const cardY = 60;
    const cardW = 515;
    const cardH = 380;

    // Header gradient bar (solid deep indigo + cyan accent stripe)
    doc.roundedRect(cardX, cardY, cardW, cardH, 16).fillAndStroke('#FFFFFF', '#E2E8F0');
    doc.save();
    doc.roundedRect(cardX, cardY, cardW, 92, 16).clip();
    doc.rect(cardX, cardY, cardW, 92).fill('#4338CA');
    doc.rect(cardX, cardY + 86, cardW, 6).fill('#06B6D4');
    doc.restore();

    // Brand text
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('EventSphere', cardX + 26, cardY + 24);
    doc.fillColor('#E0E7FF').fontSize(10).font('Helvetica').text('Official Digital Entry Pass • Discover. Book. Experience.', cardX + 26, cardY + 50);

    // Status pill
    const statusText = String(ticket.status || 'valid').toUpperCase();
    const statusBg = ticket.status === 'valid' ? '#16A34A' : ticket.status === 'used' ? '#F59E0B' : '#DC2626';
    doc.roundedRect(cardX + cardW - 116, cardY + 28, 90, 28, 14).fill(statusBg);
    doc.fillColor('#FFFFFF').fontSize(10).font('Helvetica-Bold').text(statusText, cardX + cardW - 116, cardY + 37, { width: 90, align: 'center' });

    // Event Title
    doc.fillColor('#0F172A').fontSize(18).font('Helvetica-Bold').text(ticket.event_title, cardX + 26, cardY + 114, { width: 320 });

    // Event Metadata
    const leftX = cardX + 26;
    let y = cardY + 168;
    const drawField = (label, value, x = leftX, width = 155) => {
      doc.fillColor('#64748B').fontSize(8.5).font('Helvetica-Bold').text(label.toUpperCase(), x, y);
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica').text(String(value || '—'), x, y + 12, { width });
    };

    const eventDate = ticket.event_date ? new Date(ticket.event_date).toLocaleDateString('en-PK', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) : 'TBA';
    drawField('Date', eventDate, leftX, 150);
    drawField('Time', `${String(ticket.start_time || '').slice(0, 5)} – ${String(ticket.end_time || '').slice(0, 5)}`, leftX + 165, 140);
    y += 46;

    drawField('Venue', `${ticket.venue_name}, ${ticket.city}`, leftX, 305);
    y += 46;

    drawField('Attendee', ticket.attendee_name, leftX, 155);
    drawField('Ticket Type', ticket.ticket_type_name, leftX + 165, 140);
    y += 46;

    drawField('Seat', ticket.seat_code || 'General Admission', leftX, 155);
    drawField('Booking Ref', ticket.booking_reference, leftX + 165, 140);

    // Divider line before QR
    doc.moveTo(cardX + 345, cardY + 112).lineTo(cardX + 345, cardY + cardH - 28).dash(4, { space: 4 }).stroke('#CBD5E1');
    doc.undash();

    // QR Code section
    const qrX = cardX + 368;
    const qrY = cardY + 132;
    doc.roundedRect(qrX - 10, qrY - 10, 144, 144, 12).fillAndStroke('#F8FAFC', '#E2E8F0');
    doc.image(qrBuffer, qrX, qrY, { width: 124, height: 124 });
    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text(ticket.ticket_code, qrX - 12, qrY + 148, { width: 148, align: 'center' });
    doc.fillColor('#64748B').fontSize(8.5).font('Helvetica').text('Present this QR code at the venue gate for one-time entry verification.', qrX - 14, qrY + 168, { width: 152, align: 'center' });

    // Footer instructions below card
    doc.fillColor('#475569').fontSize(10).font('Helvetica-Bold').text('Important Entry Guidelines', cardX, cardY + cardH + 28);
    doc.fillColor('#64748B').fontSize(9.5).font('Helvetica').list(
      [
        'Each QR ticket is unique and valid for a single check-in only. Do not share screenshots publicly.',
        'Please arrive 30 minutes prior to the event start time with a valid digital or printed copy of this ticket.',
        'Ticket validity and attendee details are verified in real time against the EventSphere server.',
        `Issued to: ${ticket.attendee_email}  |  Price: ${ticket.currency || 'PKR'} ${Number(ticket.unit_price || 0).toLocaleString()}`,
      ],
      cardX + 10,
      cardY + cardH + 48,
      { width: cardW - 20, lineGap: 4 }
    );

    doc.end();
  });
}
