import http from 'http';
import app from './app.js';
import { env } from './config/env.js';
import { checkDbHealth, pool } from './config/db.js';
import { initSocket } from './sockets/index.js';
import { releaseExpiredReservations } from './services/seatService.js';

const server = http.createServer(app);
initSocket(server);

// Periodically expire held seats every 60 seconds
const reservationTimer = setInterval(() => {
  releaseExpiredReservations().catch((err) => {
    console.warn('[SeatCleanup] Error:', err.message);
  });
}, 60 * 1000);

async function start() {
  try {
    await checkDbHealth();
    console.log(`[EventSphere DB] Connected to MySQL (${env.db.host}:${env.db.port}/${env.db.database})`);
  } catch (err) {
    console.warn(`[EventSphere DB] Warning: Could not connect to MySQL yet (${err.message}). Server starting anyway — /api/health will report status.`);
  }

  server.listen(env.port, () => {
    console.log(`[EventSphere API] Server running at http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

function shutdown(signal) {
  console.log(`[EventSphere] Received ${signal}, shutting down gracefully...`);
  clearInterval(reservationTimer);
  server.close(async () => {
    try {
      await pool.end();
    } catch {
      // ignore
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
