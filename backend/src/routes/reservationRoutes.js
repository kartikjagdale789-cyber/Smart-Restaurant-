import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as reservationController from '../controllers/reservationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createReservationSchema,
  updateReservationSchema,
  updateReservationStatusSchema,
} from '../validators/reservationValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_RESERVATIONS));

router.get('/availability', reservationController.getAvailability);
router.get('/', reservationController.listReservations);
router.post('/', validateBody(createReservationSchema), reservationController.createReservation);
router.get('/:id', reservationController.getReservationById);
router.put('/:id', validateBody(updateReservationSchema), reservationController.updateReservation);
router.patch(
  '/:id/status',
  validateBody(updateReservationStatusSchema),
  reservationController.updateReservationStatus
);
router.delete('/:id', reservationController.deleteReservation);

export default router;
