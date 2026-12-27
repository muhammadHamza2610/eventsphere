import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { unauthorized, forbidden } from '../utils/errors.js';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.es_token) {
    return req.cookies.es_token;
  }
  if (req.query?.token && req.path.endsWith('/pdf')) {
    return String(req.query.token);
  }
  return null;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next(unauthorized('Authentication token missing'));

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwt.secret);
    } catch {
      return next(unauthorized('Invalid or expired session token'));
    }

    const rows = await query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.email_verified,
              up.avatar_url, up.city,
              op.id AS organizer_profile_id, op.organization_name, op.verification_status
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN organizer_profiles op ON op.user_id = u.id
       WHERE u.id = ? LIMIT 1`,
      [decoded.sub]
    );

    if (!rows.length) return next(unauthorized('User account no longer exists'));
    const user = rows[0];
    if (user.status !== 'active') {
      return next(forbidden('Your account is inactive or suspended. Please contact support.'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    const rows = await query(
      'SELECT id, full_name, email, phone, role, status, email_verified FROM users WHERE id = ? LIMIT 1',
      [decoded.sub]
    );
    if (rows.length && rows[0].status === 'active') {
      req.user = rows[0];
    }
  } catch {
    // ignore invalid optional token
  }
  return next();
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!allowedRoles.includes(req.user.role)) {
      return next(forbidden('Insufficient role permissions for this resource'));
    }
    return next();
  };
}
