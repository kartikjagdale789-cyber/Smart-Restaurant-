import { Router } from 'express';
import { PERMISSIONS, ROLES } from '../config/roles.js';
import * as tableController from '../controllers/tableController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles, requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createTableSchema, updateTableSchema } from '../validators/tableValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_TABLES));

router.get('/', tableController.listTables);
router.get('/:id/qr', tableController.getTableQr);
router.put('/:id', validateBody(updateTableSchema), tableController.updateTable);

// Structural & sensitive QR operations restricted to Owners, Managers, and Super Admins
router.post(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER),
  validateBody(createTableSchema),
  tableController.createTable
);
router.delete(
  '/:id',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER),
  tableController.deleteTable
);
router.post(
  '/:id/generate-qr',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER),
  tableController.generateTableQr
);
router.post(
  '/:id/revoke-qr',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER),
  tableController.revokeTableQr
);

export default router;
