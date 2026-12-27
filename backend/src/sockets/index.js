import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        socket.user = null;
        return next();
      }
      const decoded = jwt.verify(String(token), env.jwt.secret);
      const rows = await query('SELECT id, role, status FROM users WHERE id = ? LIMIT 1', [decoded.sub]);
      if (rows.length && rows[0].status === 'active') {
        socket.user = rows[0];
      } else {
        socket.user = null;
      }
      return next();
    } catch {
      socket.user = null;
      return next();
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'super_admin') {
        socket.join('role:admin');
      }
      if (socket.user.role === 'organizer') {
        socket.join(`organizer:${socket.user.id}`);
      }
    }

    // Public room for live ticket availability on an event detail page
    socket.on('join:event', (eventId) => {
      const id = Number(eventId);
      if (Number.isInteger(id) && id > 0) {
        socket.join(`event:${id}`);
      }
    });

    socket.on('leave:event', (eventId) => {
      const id = Number(eventId);
      if (Number.isInteger(id) && id > 0) {
        socket.leave(`event:${id}`);
      }
    });

    // Authorized room for event check-in staff & organizers
    socket.on('join:event:ops', async (eventId) => {
      try {
        if (!socket.user) return;
        const id = Number(eventId);
        if (!Number.isInteger(id) || id <= 0) return;

        if (socket.user.role === 'super_admin') {
          socket.join(`event:ops:${id}`);
          return;
        }
        if (socket.user.role === 'organizer') {
          const rows = await query('SELECT id FROM events WHERE id = ? AND organizer_id = ? LIMIT 1', [id, socket.user.id]);
          if (rows.length) socket.join(`event:ops:${id}`);
          return;
        }
        if (socket.user.role === 'staff') {
          const rows = await query(
            'SELECT id FROM staff_event_assignments WHERE event_id = ? AND staff_user_id = ? AND is_active = 1 LIMIT 1',
            [id, socket.user.id]
          );
          if (rows.length) socket.join(`event:ops:${id}`);
        }
      } catch {
        // ignore unauthorized room join errors
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, eventName, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit(eventName, payload);
}

export function emitToOrganizer(organizerId, eventName, payload) {
  if (!ioInstance || !organizerId) return;
  ioInstance.to(`organizer:${organizerId}`).emit(eventName, payload);
}

export function emitToAdmins(eventName, payload) {
  if (!ioInstance) return;
  ioInstance.to('role:admin').emit(eventName, payload);
}

export function emitEventUpdate(eventId, eventName, payload) {
  if (!ioInstance || !eventId) return;
  ioInstance.to(`event:${eventId}`).emit(eventName, payload);
}

export function emitEventOps(eventId, eventName, payload) {
  if (!ioInstance || !eventId) return;
  ioInstance.to(`event:ops:${eventId}`).emit(eventName, payload);
}
