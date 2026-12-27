import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { hmacSign, safeCompare } from '../utils/helpers.js';

export function buildSignedQrPayload(ticketCode, verificationToken, eventId) {
  const core = `ES1|${ticketCode}|${eventId}|${verificationToken}`;
  const sig = hmacSign(core, env.signingKey).slice(0, 16);
  return `${core}|${sig}`;
}

export function parseQrInput(rawInput) {
  const input = String(rawInput || '').trim();
  if (!input) return { ticketCode: null, verificationToken: null, signatureValid: false };

  // Signed QR payload format: ES1|TKT-XXXX|eventId|token|sig
  if (input.startsWith('ES1|')) {
    const parts = input.split('|');
    if (parts.length !== 5) {
      return { ticketCode: null, verificationToken: null, signatureValid: false };
    }
    const [, ticketCode, eventId, verificationToken, sig] = parts;
    const expected = hmacSign(`ES1|${ticketCode}|${eventId}|${verificationToken}`, env.signingKey).slice(0, 16);
    return {
      ticketCode,
      eventId: Number(eventId),
      verificationToken,
      signatureValid: safeCompare(sig, expected),
      method: 'qr_camera',
    };
  }

  // Manual ticket code entry
  return {
    ticketCode: input.toUpperCase(),
    verificationToken: null,
    signatureValid: true, // backend always checks DB state authoritatively
    method: 'manual_code',
  };
}

export async function generateQrDataUrl(payload) {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

export async function generateQrBuffer(payload) {
  return QRCode.toBuffer(payload, {
    width: 320,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}
