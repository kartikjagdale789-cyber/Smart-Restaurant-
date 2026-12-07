import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as kitchenController from '../controllers/kitchenController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createStationSchema,
  updateStationSchema,
  updateTicketPrioritySchema,
} from '../validators/kitchenValidator.js';

const router = Router();

router.use(authenticate);

// Kitchen Stations (KDS staff & managers can list; only MANAGE_STATIONS can create/edit/delete)
router.get(
  '/stations',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.listStations
);
router.post(
  '/stations',
  requirePermissions(PERMISSIONS.MANAGE_STATIONS),
  validateBody(createStationSchema),
  kitchenController.createStation
);
router.put(
  '/stations/:id',
  requirePermissions(PERMISSIONS.MANAGE_STATIONS),
  validateBody(updateStationSchema),
  kitchenController.updateStation
);
router.delete(
  '/stations/:id',
  requirePermissions(PERMISSIONS.MANAGE_STATIONS),
  kitchenController.deleteStation
);

// Kitchen Tickets (strictly guarded by OPERATE_KDS + station assignment check inside service)
router.get(
  '/tickets',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.listTickets
);
router.get(
  '/tickets/:id',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.getTicketById
);
router.patch(
  '/tickets/:id/accept',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.acceptTicket
);
router.patch(
  '/tickets/:id/start',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.startTicket
);
router.patch(
  '/tickets/:id/ready',
  requirePermissions(PERMISSIONS.OPERATE_KDS),
  kitchenController.markTicketReady
);
router.patch(
  '/tickets/:id/cancel',
  requirePermissions(PERMISSIONS.MANAGE_STATIONS),
  kitchenController.cancelTicket
);
router.patch(
  '/tickets/:id/priority',
  requirePermissions(PERMISSIONS.MANAGE_PRIORITY),
  validateBody(updateTicketPrioritySchema),
  kitchenController.updateTicketPriority
);

export default router;
