import crypto from 'crypto';
import { env } from '../config/env.js';
import { hmacSign, safeCompare } from '../utils/helpers.js';

/**
 * Payment Adapter Layer
 * Supports:
 *  - test_sandbox: Clearly labelled development/demo payment simulator with HMAC-verified confirm step.
 *  - manual_cash: Pending booking awaiting organizer/admin cash confirmation.
 *  - gateway_adapter: Placeholder interface for real providers (Stripe, JazzCash, EasyPaisa) via .env.
 *
 * Security: Never trusts client-submitted payment amounts or status. Never stores card numbers or CVVs.
 */
export function calculatePricing(subtotal, discountAmount = 0, feePercent = env.payment.serviceFeePercent, taxPercent = env.payment.taxPercent) {
  const safeSub = Math.max(0, Number(subtotal || 0));
  const safeDisc = Math.min(safeSub, Math.max(0, Number(discountAmount || 0)));
  const discountedSubtotal = Math.max(0, safeSub - safeDisc);
  const serviceFee = discountedSubtotal > 0 ? Math.round(discountedSubtotal * (Number(feePercent) / 100) * 100) / 100 : 0;
  const taxAmount = discountedSubtotal > 0 ? Math.round(discountedSubtotal * (Number(taxPercent) / 100) * 100) / 100 : 0;
  const totalAmount = Math.round((discountedSubtotal + serviceFee + taxAmount) * 100) / 100;
  return {
    subtotal: Math.round(safeSub * 100) / 100,
    discountAmount: Math.round(safeDisc * 100) / 100,
    serviceFee,
    taxAmount,
    totalAmount,
  };
}

export function createTransactionReference(provider = 'test_sandbox') {
  const prefix = provider === 'manual_cash' ? 'CASH' : provider === 'test_sandbox' ? 'SBX' : 'PAY';
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function createSandboxIntent({ bookingId, bookingRef, amount, currency, transactionRef }) {
  const payload = `${bookingId}|${bookingRef}|${Number(amount).toFixed(2)}|${currency}|${transactionRef}`;
  const verificationSignature = hmacSign(payload, env.payment.webhookSecret);
  return {
    provider: 'test_sandbox',
    mode: 'TEST_SANDBOX_SIMULATOR',
    notice: 'Development/demo test mode — no real money is charged.',
    transactionReference: transactionRef,
    verificationSignature,
    amount: Number(amount),
    currency,
  };
}

export function verifySandboxSignature({ bookingId, bookingRef, amount, currency, transactionRef, signature }) {
  const payload = `${bookingId}|${bookingRef}|${Number(amount).toFixed(2)}|${currency}|${transactionRef}`;
  const expected = hmacSign(payload, env.payment.webhookSecret);
  return safeCompare(signature, expected);
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  const expected = hmacSign(rawBody, env.payment.webhookSecret);
  return safeCompare(signatureHeader, expected);
}
