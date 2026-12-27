import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createBookingSchema, confirmPaymentSchema } from '../validators/schemas.js';
import * as bookingCtrl from '../controllers/bookingController.js';

const router = Router();

router.get('/validate-coupon', authenticate, asyncHandler(bookingCtrl.validateCoupon));
router.get('/my-bookings', authenticate, asyncHandler(bookingCtrl.getMyBookings));
router.post('/', authenticate, validate(createBookingSchema), asyncHandler(bookingCtrl.createBooking));
router.post('/payments/confirm-sandbox', authenticate, validate(confirmPaymentSchema), asyncHandler(bookingCtrl.confirmSandboxPayment));
router.post('/:id/confirm-cash', authenticate, authorize('organizer', 'super_admin'), asyncHandler(bookingCtrl.confirmManualCashPayment));
router.get('/:id', authenticate, asyncHandler(bookingCtrl.getBookingById));
router.post('/:id/cancel', authenticate, asyncHandler(bookingCtrl.cancelBooking));

export default router;
