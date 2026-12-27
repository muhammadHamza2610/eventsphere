import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

// Generate ephemeral secret in non-production dev only if missing; require explicit secret in production.
const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'eventsphere-dev-local-jwt-secret-change-in-production-9f8e7d6c5b4a');
if (isProd && !jwtSecret) {
  throw new Error('JWT_SECRET must be set in production environment');
}

const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || 'eventsphere-dev-webhook-secret-change-in-production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5000),
  appName: process.env.APP_NAME || 'EventSphere',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  apiUrl: process.env.API_URL || 'http://localhost:5000',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'eventsphere',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 15),
  },
  jwt: {
    secret: jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
    max: Number(process.env.RATE_LIMIT_MAX || 400),
    authMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 40),
  },
  uploadDir: path.resolve(__dirname, '../../../uploads'),
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_MB || 5) * 1024 * 1024,
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'EventSphere <noreply@eventsphere.local>',
  },
  payment: {
    provider: process.env.PAYMENT_GATEWAY_PROVIDER || 'test_sandbox',
    webhookSecret,
    serviceFeePercent: Number(process.env.PLATFORM_SERVICE_FEE_PERCENT ?? 2.5),
    taxPercent: Number(process.env.PLATFORM_TAX_PERCENT ?? 0),
  },
  seatReservationMinutes: Number(process.env.SEAT_RESERVATION_MINUTES || 10),
  signingKey: crypto.createHash('sha256').update(jwtSecret + ':qr').digest('hex'),
};
