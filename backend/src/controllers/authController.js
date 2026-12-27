import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { signToken } from '../middleware/auth.js';
import { badRequest, unauthorized, notFound, conflict } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { generateToken, uniqueSlug, toMysqlDateTime } from '../utils/helpers.js';
import { sendEmail, emailTemplates } from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';

function sanitizeUser(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    status: row.status,
    email_verified: Boolean(row.email_verified),
    avatar_url: row.avatar_url || null,
    bio: row.bio || null,
    city: row.city || null,
    country: row.country || 'Pakistan',
    address: row.address || null,
    gender: row.gender || null,
    newsletter_opt_in: row.newsletter_opt_in !== undefined ? Boolean(row.newsletter_opt_in) : true,
    organizer_profile: row.organizer_profile_id
      ? {
          id: row.organizer_profile_id,
          organization_name: row.organization_name,
          verification_status: row.verification_status,
          website_url: row.website_url || null,
          description: row.org_description || null,
        }
      : null,
    created_at: row.created_at,
  };
}

async function fetchFullUser(userId) {
  const rows = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.email_verified, u.created_at,
            up.avatar_url, up.bio, up.city, up.country, up.address, up.gender, up.newsletter_opt_in,
            op.id AS organizer_profile_id, op.organization_name, op.verification_status, op.website_url,
            op.description AS org_description
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN organizer_profiles op ON op.user_id = u.id
     WHERE u.id = ? LIMIT 1`,
    [userId]
  );
  return rows.length ? sanitizeUser(rows[0]) : null;
}

export async function register(req, res) {
  const { full_name, email, phone, password, role, organization_name } = req.body;

  const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existing.length) throw conflict('An account with this email already exists');

  const safeRole = role === 'organizer' ? 'organizer' : 'attendee';
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const verifyToken = generateToken(24);

  const userId = await withTransaction(async (conn) => {
    const [result] = await conn.execute(
      `INSERT INTO users (full_name, email, phone, password_hash, role, status, email_verified, email_verify_token)
       VALUES (?, ?, ?, ?, ?, 'active', 0, ?)`,
      [full_name, email, phone || null, passwordHash, safeRole, verifyToken]
    );
    const id = result.insertId;

    await conn.execute('INSERT INTO user_profiles (user_id, country) VALUES (?, ?)', [id, 'Pakistan']);
    await conn.execute('INSERT INTO wishlists (user_id, name) VALUES (?, ?)', [id, 'Saved Events']);

    if (safeRole === 'organizer') {
      const orgName = organization_name?.trim() || `${full_name} Events`;
      await conn.execute(
        `INSERT INTO organizer_profiles (user_id, organization_name, slug, contact_email, contact_phone, verification_status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
        [id, orgName, uniqueSlug(orgName), email, phone || null]
      );
    }
    return id;
  });

  const user = await fetchFullUser(userId);
  const token = signToken(user);

  const verifyUrl = `${env.appUrl}/verify-email?token=${verifyToken}`;
  await sendEmail({ to: email, ...emailTemplates.welcomeVerify(full_name, verifyUrl) });
  await createNotification({
    userId,
    title: 'Welcome to EventSphere!',
    message:
      safeRole === 'organizer'
        ? 'Your organizer account is created. You can draft events while our team reviews your verification.'
        : 'Start discovering amazing events across Pakistan and book instant QR tickets.',
    type: 'success',
    link: safeRole === 'organizer' ? '/organizer/dashboard' : '/events',
  });
  await logAudit({ userId, action: 'USER_REGISTER', entityType: 'user', entityId: userId, details: { role: safeRole }, req });

  return sendSuccess(res, {
    status: 201,
    message: 'Account created successfully',
    data: { token, user, dev_verify_url: env.isProd ? undefined : verifyUrl },
  });
}

export async function login(req, res) {
  const { email, password } = req.body;
  const rows = await query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
  if (!rows.length) throw unauthorized('Invalid email or password');

  const userRow = rows[0];
  const valid = await bcrypt.compare(password, userRow.password_hash);
  if (!valid) throw unauthorized('Invalid email or password');
  if (userRow.status !== 'active') throw unauthorized('Your account has been deactivated or suspended');

  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userRow.id]);

  const user = await fetchFullUser(userRow.id);
  const token = signToken(user);

  await logAudit({ userId: user.id, action: 'USER_LOGIN', entityType: 'user', entityId: user.id, req });

  return sendSuccess(res, {
    message: 'Signed in successfully',
    data: { token, user },
  });
}

export async function logout(req, res) {
  res.clearCookie('es_token');
  return sendSuccess(res, { message: 'Signed out successfully' });
}

export async function me(req, res) {
  const user = await fetchFullUser(req.user.id);
  return sendSuccess(res, { data: { user } });
}

export async function updateProfile(req, res) {
  const userId = req.user.id;
  const { full_name, phone, bio, city, country, address, gender, newsletter_opt_in, organization_name, website_url } = req.body;

  if (full_name !== undefined || phone !== undefined) {
    await query(
      `UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?`,
      [full_name ?? null, phone ?? null, userId]
    );
  }

  await query(
    `INSERT INTO user_profiles (user_id, bio, city, country, address, gender, newsletter_opt_in)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       bio = COALESCE(VALUES(bio), bio),
       city = COALESCE(VALUES(city), city),
       country = COALESCE(VALUES(country), country),
       address = COALESCE(VALUES(address), address),
       gender = COALESCE(VALUES(gender), gender),
       newsletter_opt_in = COALESCE(VALUES(newsletter_opt_in), newsletter_opt_in)`,
    [
      userId,
      bio ?? null,
      city ?? null,
      country ?? 'Pakistan',
      address ?? null,
      gender ?? null,
      newsletter_opt_in !== undefined ? (newsletter_opt_in ? 1 : 0) : 1,
    ]
  );

  if (req.user.role === 'organizer' && (organization_name !== undefined || website_url !== undefined)) {
    await query(
      `UPDATE organizer_profiles
       SET organization_name = COALESCE(?, organization_name),
           website_url = COALESCE(?, website_url)
       WHERE user_id = ?`,
      [organization_name ?? null, website_url ?? null, userId]
    );
  }

  const user = await fetchFullUser(userId);
  return sendSuccess(res, { message: 'Profile updated', data: { user } });
}

export async function uploadAvatarHandler(req, res) {
  if (!req.file) throw badRequest('Please upload an image file');
  const avatarUrl = `/uploads/avatars/${req.file.filename}`;
  await query(
    `INSERT INTO user_profiles (user_id, avatar_url) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE avatar_url = VALUES(avatar_url)`,
    [req.user.id, avatarUrl]
  );
  const user = await fetchFullUser(req.user.id);
  return sendSuccess(res, { message: 'Avatar updated', data: { avatar_url: avatarUrl, user } });
}

export async function forgotPassword(req, res) {
  const { email } = req.body;
  const rows = await query('SELECT id, full_name, email FROM users WHERE email = ? LIMIT 1', [email]);
  let devResetUrl;

  if (rows.length) {
    const token = generateToken(24);
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await query('UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?', [
      token,
      toMysqlDateTime(expires),
      rows[0].id,
    ]);
    const resetUrl = `${env.appUrl}/reset-password?token=${token}`;
    await sendEmail({ to: email, ...emailTemplates.passwordReset(rows[0].full_name, resetUrl) });
    if (!env.isProd) devResetUrl = resetUrl;
  }

  return sendSuccess(res, {
    message: 'If an account with that email exists, a password reset link has been sent.',
    data: devResetUrl ? { dev_reset_url: devResetUrl } : null,
  });
}

export async function resetPassword(req, res) {
  const { token, password } = req.body;
  const rows = await query(
    'SELECT id FROM users WHERE password_reset_token = ? AND password_reset_expires > NOW() LIMIT 1',
    [token]
  );
  if (!rows.length) throw badRequest('Reset link is invalid or has expired');

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  await query(
    'UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL WHERE id = ?',
    [passwordHash, rows[0].id]
  );
  await logAudit({ userId: rows[0].id, action: 'PASSWORD_RESET', entityType: 'user', entityId: rows[0].id, req });
  return sendSuccess(res, { message: 'Password reset successfully. You can now sign in.' });
}

export async function verifyEmail(req, res) {
  const token = String(req.body?.token || req.query?.token || '');
  if (!token) throw badRequest('Verification token missing');
  const rows = await query('SELECT id FROM users WHERE email_verify_token = ? LIMIT 1', [token]);
  if (!rows.length) throw badRequest('Invalid or already-used verification token');
  await query('UPDATE users SET email_verified = 1, email_verify_token = NULL WHERE id = ?', [rows[0].id]);
  return sendSuccess(res, { message: 'Email verified successfully' });
}
