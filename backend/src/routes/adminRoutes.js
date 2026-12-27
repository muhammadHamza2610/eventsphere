import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authenticate, authorize } from '../middleware/auth.js';
import * as adminCtrl from '../controllers/adminController.js';

const router = Router();
router.use(authenticate, authorize('super_admin'));

router.get('/dashboard', asyncHandler(adminCtrl.getAdminDashboard));
router.get('/users', asyncHandler(adminCtrl.getUsers));
router.patch('/users/:id/status', asyncHandler(adminCtrl.updateUserStatusOrRole));
router.get('/events', asyncHandler(adminCtrl.getAllEvents));
router.patch('/events/:id/approve', asyncHandler(adminCtrl.approveOrRejectEvent));
router.get('/bookings', asyncHandler(adminCtrl.getAllBookings));
router.get('/refunds', asyncHandler(adminCtrl.getRefunds));
router.patch('/refunds/:id', asyncHandler(adminCtrl.processRefund));
router.get('/reviews', asyncHandler(adminCtrl.getAllReviews));
router.patch('/reviews/:id', asyncHandler(adminCtrl.moderateReview));
router.get('/settings', asyncHandler(adminCtrl.getSettings));
router.put('/settings', asyncHandler(adminCtrl.updateSettings));
router.get('/audit-logs', asyncHandler(adminCtrl.getAuditLogs));
router.post('/staff-assignments', asyncHandler(adminCtrl.assignStaffToEvent));

export default router;
