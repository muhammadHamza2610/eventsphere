import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { env } from './config/env.js';
import { checkDbHealth } from './config/db.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import organizerRoutes from './routes/organizerRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import miscRoutes from './routes/miscRoutes.js';

const app = express();

// Trust proxy behind Nginx / Render / Railway
app.set('trust proxy', 1);

// Security headers (allow cross-origin loading of uploaded event images)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

// CORS
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || env.corsOrigin.includes('*') || env.corsOrigin.includes(origin)) {
        return cb(null, true);
      }
      // Allow localhost dev variants
      if (!env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    credentials: true,
  })
);

// Logging & body parsing
app.use(morgan(env.isProd ? 'combined' : 'dev'));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));

// Global rate limiter
app.use(
  '/api',
  rateLimit({
    windowMs: env.rateLimit.windowMs,
    max: env.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Rate limit exceeded. Please try again later.' },
  })
);

// Serve uploaded images safely
app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d', dotfiles: 'deny' }));

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  try {
    const dbOk = await checkDbHealth();
    return res.status(dbOk ? 200 : 503).json({
      success: dbOk,
      service: 'EventSphere API',
      status: dbOk ? 'healthy' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      environment: env.nodeEnv,
      payment_mode: env.payment.provider,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      service: 'EventSphere API',
      status: 'unhealthy',
      database: 'disconnected',
      error: env.isProd ? 'Database unreachable' : err.message,
    });
  }
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/organizer', organizerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', miscRoutes);

// Optional production static frontend serving (single-server deployment)
const frontendDist = path.resolve(env.uploadDir, '../frontend/dist');
if (env.isProd) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'), (err) => {
      if (err) next();
    });
  });
}

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
