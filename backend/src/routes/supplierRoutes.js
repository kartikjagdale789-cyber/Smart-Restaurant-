import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as supplierController from '../controllers/supplierController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createSupplierSchema,
  toggleSupplierStatusSchema,
  updateSupplierSchema,
} from '../validators/supplierValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_SUPPLIERS));

router.get('/', supplierController.listSuppliers);
router.post('/', validateBody(createSupplierSchema), supplierController.createSupplier);
router.get('/:id', supplierController.getSupplierById);
router.put('/:id', validateBody(updateSupplierSchema), supplierController.updateSupplier);
router.patch(
  '/:id/status',
  validateBody(toggleSupplierStatusSchema),
  supplierController.toggleSupplierStatus
);
router.delete('/:id', supplierController.deleteSupplier);
router.get('/:id/purchases', supplierController.getSupplierPurchases);

export default router;
