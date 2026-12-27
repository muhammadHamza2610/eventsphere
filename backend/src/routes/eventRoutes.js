import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate, authorize, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadEventImage } from '../middleware/upload.js';
import { createEventSchema, reserveSeatsSchema } from '../validators/schemas.js';
import * as eventCtrl from '../controllers/eventController.js';
import * as miscCtrl from '../controllers/miscController.js';

const router = Router();

router.get('/categories', asyncHandler(eventCtrl.getCategories));
router.get('/cities', asyncHandler(eventCtrl.getCities));
router.post('/upload-banner', authenticate, authorize('organizer', 'super_admin'), uploadEventImage.single('banner'), asyncHandler(eventCtrl.uploadEventBanner));

router.get('/', optionalAuth, asyncHandler(eventCtrl.listEvents));
router.get('/:id', optionalAuth, asyncHandler(eventCtrl.getEventById));
router.get('/:id/seats', optionalAuth, asyncHandler(eventCtrl.getEventSeats));
router.post('/:id/seats/reserve', authenticate, validate(reserveSeatsSchema), asyncHandler(eventCtrl.reserveSeats));
router.get('/:id/reviews', asyncHandler(miscCtrl.getEventReviews));
router.post('/:id/report', optionalAuth, asyncHandler(miscCtrl.reportEvent));

router.post('/', authenticate, authorize('organizer', 'super_admin'), validate(createEventSchema), asyncHandler(eventCtrl.createEvent));
router.put('/:id', authenticate, authorize('organizer', 'super_admin'), asyncHandler(eventCtrl.updateEvent));
router.patch('/:id/status', authenticate, authorize('organizer', 'super_admin'), asyncHandler(eventCtrl.updateEventStatus));
router.post('/:id/duplicate', authenticate, authorize('organizer', 'super_admin'), asyncHandler(eventCtrl.duplicateEvent));
router.delete('/:id', authenticate, authorize('organizer', 'super_admin'), asyncHandler(eventCtrl.deleteEvent));

export default router;
