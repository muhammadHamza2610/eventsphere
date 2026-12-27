import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;
const isSmtpConfigured = Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);

if (isSmtpConfigured) {
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

function wrapHtml(title, bodyHtml) {
  return `<!doctype html>
  <html>
  <head><meta charset="utf-8"><title>${title}</title></head>
  <body style="margin:0;padding:24px;background:#F8FAFC;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A;">
    <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#4338CA,#2563EB);padding:24px 32px;color:#FFFFFF;">
        <h1 style="margin:0;font-size:22px;letter-spacing:-0.02em;">EventSphere</h1>
        <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Discover. Book. Experience.</p>
      </div>
      <div style="padding:28px 32px;font-size:15px;line-height:1.6;">
        <h2 style="margin:0 0 12px;font-size:20px;color:#0F172A;">${title}</h2>
        ${bodyHtml}
      </div>
      <div style="padding:16px 32px;background:#F1F5F9;color:#64748B;font-size:12px;text-align:center;">
        © ${new Date().getFullYear()} EventSphere. This is an automated notification.
      </div>
    </div>
  </body>
  </html>`;
}

export async function sendEmail({ to, subject, html, text }) {
  const mail = {
    from: env.smtp.from,
    to,
    subject,
    html: html || wrapHtml(subject, `<p>${text || ''}</p>`),
    text: text || subject,
  };

  if (!isSmtpConfigured || !transporter) {
    console.log(`[Email Dev Preview] To: ${to} | Subject: ${subject}`);
    return { delivered: false, mode: 'dev_preview' };
  }

  try {
    const info = await transporter.sendMail(mail);
    return { delivered: true, messageId: info.messageId, mode: 'smtp' };
  } catch (err) {
    console.warn(`[Email Error] Failed sending to ${to}: ${err.message}`);
    return { delivered: false, error: err.message, mode: 'smtp_failed' };
  }
}

export const emailTemplates = {
  welcomeVerify: (name, verifyUrl) => ({
    subject: 'Welcome to EventSphere – Verify Your Email',
    html: wrapHtml(
      `Welcome aboard, ${name}!`,
      `<p>Thanks for joining EventSphere. Please verify your email address to unlock full ticket booking and event alerts.</p>
       <p style="margin:24px 0;"><a href="${verifyUrl}" style="background:#4338CA;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:600;">Verify Email</a></p>
       <p style="font-size:13px;color:#64748B;">If the button doesn't work, copy this link: ${verifyUrl}</p>`
    ),
    text: `Welcome ${name}! Verify your EventSphere email here: ${verifyUrl}`,
  }),
  passwordReset: (name, resetUrl) => ({
    subject: 'EventSphere – Password Reset Request',
    html: wrapHtml(
      'Reset Your Password',
      `<p>Hello ${name},</p>
       <p>We received a request to reset your EventSphere password. This link expires in 1 hour.</p>
       <p style="margin:24px 0;"><a href="${resetUrl}" style="background:#2563EB;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:600;">Reset Password</a></p>
       <p style="font-size:13px;color:#64748B;">If you didn't request this, you can safely ignore this email.</p>`
    ),
    text: `Reset your EventSphere password: ${resetUrl}`,
  }),
  bookingConfirmed: (name, booking, eventTitle) => ({
    subject: `Booking Confirmed – ${booking.booking_reference}`,
    html: wrapHtml(
      'Your Tickets Are Confirmed!',
      `<p>Hello ${name},</p>
       <p>Your booking for <strong>${eventTitle}</strong> is confirmed.</p>
       <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin:16px 0;">
         <div><strong>Booking Ref:</strong> ${booking.booking_reference}</div>
         <div><strong>Tickets:</strong> ${booking.total_quantity}</div>
         <div><strong>Total Paid:</strong> ${booking.currency} ${Number(booking.total_amount).toLocaleString()}</div>
       </div>
       <p>Sign in to your EventSphere dashboard to view your QR codes and download PDF tickets.</p>`
    ),
    text: `Booking ${booking.booking_reference} confirmed for ${eventTitle}.`,
  }),
  eventApproval: (name, eventTitle, action, remarks) => ({
    subject: `Event Update – ${eventTitle} (${action})`,
    html: wrapHtml(
      `Event ${action.toUpperCase()}`,
      `<p>Hello ${name},</p>
       <p>Your event <strong>${eventTitle}</strong> has been marked as <strong>${action}</strong> by the EventSphere administration team.</p>
       ${remarks ? `<p><strong>Remarks:</strong> ${remarks}</p>` : ''}`
    ),
    text: `Event "${eventTitle}" status updated: ${action}. ${remarks || ''}`,
  }),
  bookingCancelled: (name, bookingRef, eventTitle) => ({
    subject: `Booking Cancelled – ${bookingRef}`,
    html: wrapHtml(
      'Booking Cancelled',
      `<p>Hello ${name},</p><p>Your booking <strong>${bookingRef}</strong> for <strong>${eventTitle}</strong> has been cancelled.</p>`
    ),
    text: `Booking ${bookingRef} for ${eventTitle} has been cancelled.`,
  }),
};
