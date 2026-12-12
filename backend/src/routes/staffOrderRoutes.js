import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as staffOrderController from '../controllers/staffOrderController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  cancelOrderSchema,
  rejectOrderSchema,
  updateOrderPrioritySchema,
} from '../validators/staffOrderValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.VIEW_STAFF_ORDERS));

router.get('/', staffOrderController.listStaffOrders);
router.get('/:id', staffOrderController.getStaffOrderById);

router.patch(
  '/:id/accept',
  requirePermissions(PERMISSIONS.VERIFY_ORDERS),
  staffOrderController.acceptOrder
);
router.patch(
  '/:id/reject',
  requirePermissions(PERMISSIONS.VERIFY_ORDERS),
  validateBody(rejectOrderSchema),
  staffOrderController.rejectOrder
);
router.post(
  '/:id/send-to-kitchen',
  requirePermissions(PERMISSIONS.VERIFY_ORDERS),
  staffOrderController.sendToKitchen
);
router.patch(
  '/:id/served',
  requirePermissions(PERMISSIONS.VERIFY_ORDERS),
  staffOrderController.markOrderServed
);
router.patch(
  '/:id/priority',
  requirePermissions(PERMISSIONS.MANAGE_PRIORITY),
  validateBody(updateOrderPrioritySchema),
  staffOrderController.updateOrderPriority
);
router.patch(
  '/:id/cancel',
  requirePermissions(PERMISSIONS.VERIFY_ORDERS),
  validateBody(cancelOrderSchema),
  staffOrderController.cancelOrder
);

export default router;
