import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as posController from '../controllers/posController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  applyDiscountSchema,
  createPosOrderSchema,
  updatePosOrderItemsSchema,
} from '../validators/posBillingValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.OPERATE_POS));

router.get('/workspace', posController.getWorkspace);
router.get('/orders', posController.listOrders);
router.post('/orders', validateBody(createPosOrderSchema), posController.createOrder);
router.put(
  '/orders/:orderId/items',
  validateBody(updatePosOrderItemsSchema),
  posController.updateOrderItems
);
router.patch(
  '/orders/:orderId/discount',
  requirePermissions(PERMISSIONS.APPLY_DISCOUNT),
  validateBody(applyDiscountSchema),
  posController.applyDiscount
);
router.patch(
  '/billing-sessions/:sessionId/discount',
  requirePermissions(PERMISSIONS.APPLY_DISCOUNT),
  validateBody(applyDiscountSchema),
  posController.applySessionDiscount
);

export default router;
