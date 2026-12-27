import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate, authorize } from '../middleware/auth.js';
import * as orgCtrl from '../controllers/organizerController.js';

const router = Router();
router.use(authenticate, authorize('organizer', 'super_admin'));

router.get('/dashboard', asyncHandler(orgCtrl.getOrganizerDashboard));
router.get('/events', asyncHandler(orgCtrl.getOrganizerEvents));
router.get('/analytics', asyncHandler(orgCtrl.getOrganizerAnalytics));
router.get('/attendees', asyncHandler(orgCtrl.getOrganizerAttendees));
router.get('/attendees/export', asyncHandler(orgCtrl.exportAttendeesCsv));

export default router;
