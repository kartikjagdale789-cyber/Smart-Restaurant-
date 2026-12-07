import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as refundController from '../controllers/refundController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createRefundSchema } from '../validators/posBillingValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.OPERATE_POS));

router.get('/', refundController.listRefunds);
router.post(
  '/payments/:paymentId',
  requirePermissions(PERMISSIONS.PROCESS_REFUND),
  validateBody(createRefundSchema),
  refundController.processRefund
);

export default router;
