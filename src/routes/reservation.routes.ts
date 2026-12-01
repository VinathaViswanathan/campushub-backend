import { Router } from 'express';
import {
  cancelReservation,
  confirmReservation,
  createReservation,
  getUserReservations,
} from '../controllers/reservation.controller';
import {
  authenticate,
  requireReservationOwnerOrStaff,
  requireSelfOrStaff,
  requireStaff,
} from '../middleware/auth';

/**
 * Routes map HTTP verbs + paths to controllers (paths from docs/openapi.yaml), with the
 * authorization rule for each operation listed in front of its controller.
 */
const router: Router = Router();

const bodyUserId = requireSelfOrStaff((req) => (req.body as Record<string, unknown> | undefined)?.userId);
const pathUserId = requireSelfOrStaff((req) => req.params.userId);

router.post('/', authenticate, bodyUserId, createReservation);
router.get('/user/:userId', authenticate, pathUserId, getUserReservations);
router.patch('/:id/cancel', authenticate, requireReservationOwnerOrStaff, cancelReservation);
router.patch('/:id/confirm', authenticate, requireStaff, confirmReservation);

export default router;
