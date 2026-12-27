import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/response.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAvatar } from '../middleware/upload.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/schemas.js';
import * as authCtrl from '../controllers/authController.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again shortly.' },
});

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(authCtrl.register));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(authCtrl.login));
router.post('/logout', asyncHandler(authCtrl.logout));
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), asyncHandler(authCtrl.forgotPassword));
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), asyncHandler(authCtrl.resetPassword));
router.post('/verify-email', asyncHandler(authCtrl.verifyEmail));
router.get('/verify-email', asyncHandler(authCtrl.verifyEmail));
router.get('/me', authenticate, asyncHandler(authCtrl.me));
router.put('/profile', authenticate, validate(updateProfileSchema), asyncHandler(authCtrl.updateProfile));
router.post('/avatar', authenticate, uploadAvatar.single('avatar'), asyncHandler(authCtrl.uploadAvatarHandler));

export default router;
