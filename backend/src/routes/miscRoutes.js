import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reviewSchema, newsletterSchema, contactSchema } from '../validators/schemas.js';
import * as miscCtrl from '../controllers/miscController.js';

const router = Router();

// Reviews
router.post('/reviews', authenticate, validate(reviewSchema), asyncHandler(miscCtrl.createReview));

// Notifications
router.get('/notifications', authenticate, asyncHandler(miscCtrl.getNotifications));
router.patch('/notifications/read-all', authenticate, asyncHandler(miscCtrl.markAllNotificationsRead));
router.patch('/notifications/:id/read', authenticate, asyncHandler(miscCtrl.markNotificationRead));

// Wishlist
router.get('/wishlist', authenticate, asyncHandler(miscCtrl.getWishlist));
router.post('/wishlist/:eventId', authenticate, asyncHandler(miscCtrl.toggleWishlist));

// Public endpoints
router.get('/settings/public', asyncHandler(miscCtrl.getPublicSettings));
router.post('/newsletter', validate(newsletterSchema), asyncHandler(miscCtrl.subscribeNewsletter));
router.post('/contact', validate(contactSchema), asyncHandler(miscCtrl.submitContact));

export default router;
