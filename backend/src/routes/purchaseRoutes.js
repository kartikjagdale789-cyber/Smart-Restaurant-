import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as supplierController from '../controllers/supplierController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createPurchaseSchema } from '../validators/supplierValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_SUPPLIERS));

router.get('/', supplierController.listPurchases);
router.post('/', validateBody(createPurchaseSchema), supplierController.createPurchase);
router.get('/:id', supplierController.getPurchaseById);

export default router;
