import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function makeStorage(subdir) {
  const dir = path.join(env.uploadDir, subdir);
  fs.mkdirSync(dir, { recursive: true });
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, dir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_EXT.has(ext) ? ext : '.png';
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  });
}

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
    return cb(badRequest('Only JPG, PNG, WebP, and GIF image files are allowed'));
  }
  return cb(null, true);
}

export const uploadEventImage = multer({
  storage: makeStorage('events'),
  limits: { fileSize: env.maxFileSizeBytes },
  fileFilter,
});

export const uploadAvatar = multer({
  storage: makeStorage('avatars'),
  limits: { fileSize: env.maxFileSizeBytes },
  fileFilter,
});

export const uploadBranding = multer({
  storage: makeStorage('branding'),
  limits: { fileSize: env.maxFileSizeBytes },
  fileFilter,
});
