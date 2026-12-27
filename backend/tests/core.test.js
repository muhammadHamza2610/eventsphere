import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePricing, createSandboxIntent, verifySandboxSignature } from '../src/services/paymentService.js';
import { buildSignedQrPayload, parseQrInput } from '../src/services/qrService.js';
import { csvEscape, generateBookingRef, generateTicketCode, slugify } from '../src/utils/helpers.js';

test('pricing calculation computes subtotal, discount, fee, tax, and total accurately', () => {
  const res = calculatePricing(5000, 500, 2.5, 0);
  assert.equal(res.subtotal, 5000);
  assert.equal(res.discountAmount, 500);
  assert.equal(res.serviceFee, 112.5);
  assert.equal(res.totalAmount, 4612.5);
});

test('pricing calculation never goes negative when discount exceeds subtotal', () => {
  const res = calculatePricing(1000, 2500, 2.5, 0);
  assert.equal(res.discountAmount, 1000);
  assert.equal(res.serviceFee, 0);
  assert.equal(res.totalAmount, 0);
});

test('sandbox payment HMAC signature verifies legitimately and rejects tampering', () => {
  const intent = createSandboxIntent({
    bookingId: 42,
    bookingRef: 'ES-261228-ABC123',
    amount: 3500,
    currency: 'PKR',
    transactionRef: 'SBX-TEST-001',
  });
  assert.equal(
    verifySandboxSignature({
      bookingId: 42,
      bookingRef: 'ES-261228-ABC123',
      amount: 3500,
      currency: 'PKR',
      transactionRef: 'SBX-TEST-001',
      signature: intent.verificationSignature,
    }),
    true
  );
  // Tampered amount must fail
  assert.equal(
    verifySandboxSignature({
      bookingId: 42,
      bookingRef: 'ES-261228-ABC123',
      amount: 100,
      currency: 'PKR',
      transactionRef: 'SBX-TEST-001',
      signature: intent.verificationSignature,
    }),
    false
  );
});

test('signed QR payload parses and detects tampering', () => {
  const code = generateTicketCode();
  const payload = buildSignedQrPayload(code, 'tok_secret_123456', 7);
  const parsed = parseQrInput(payload);
  assert.equal(parsed.ticketCode, code);
  assert.equal(parsed.eventId, 7);
  assert.equal(parsed.verificationToken, 'tok_secret_123456');
  assert.equal(parsed.signatureValid, true);

  // Tamper payload eventId
  const tampered = payload.replace('|7|', '|99|');
  assert.equal(parseQrInput(tampered).signatureValid, false);
});

test('manual ticket code parsing normalizes uppercase', () => {
  const parsed = parseQrInput('tkt-a1b2c3');
  assert.equal(parsed.ticketCode, 'TKT-A1B2C3');
  assert.equal(parsed.method, 'manual_code');
});

test('helpers generate unique formatted booking refs, slugs, and escaped CSV', () => {
  assert.match(generateBookingRef(), /^ES-\d{6}-[A-F0-9]{6}$/);
  assert.equal(slugify('Pakistan AI & Cloud Summit 2027!'), 'pakistan-ai-cloud-summit-2027');
  assert.equal(csvEscape('Lahore, "Punjab"'), '"Lahore, ""Punjab"""');
});
