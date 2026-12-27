import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate, authorize } from '../middleware/auth.js';
import * as ticketCtrl from '../controllers/ticketController.js';

const router = Router();

router.get('/scanner/events', authenticate, authorize('staff', 'organizer', 'super_admin'), asyncHandler(ticketCtrl.getScannerEvents));
router.get('/scanner/events/:eventId/check-ins', authenticate, authorize('staff', 'organizer', 'super_admin'), asyncHandler(ticketCtrl.getRecentCheckIns));
router.post('/verify', authenticate, authorize('staff', 'organizer', 'super_admin'), asyncHandler(ticketCtrl.verifyTicket));
router.post('/check-in', authenticate, authorize('staff', 'organizer', 'super_admin'), asyncHandler(ticketCtrl.checkInTicket));
router.get('/:id/pdf', authenticate, asyncHandler(ticketCtrl.downloadTicketPdf));
router.get('/:id', authenticate, asyncHandler(ticketCtrl.getTicketById));

export default router;
