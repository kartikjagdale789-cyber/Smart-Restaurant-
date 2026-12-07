import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as menuController from '../controllers/menuController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createMenuItemSchema,
  updateAvailabilitySchema,
  updateMenuItemSchema,
} from '../validators/menuValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_MENU));

router.post('/', validateBody(createMenuItemSchema), menuController.createMenuItem);
router.get('/', menuController.listMenuItems);
router.get('/:id', menuController.getMenuItemById);
router.put('/:id', validateBody(updateMenuItemSchema), menuController.updateMenuItem);
router.patch(
  '/:id/availability',
  validateBody(updateAvailabilitySchema),
  menuController.updateMenuItemAvailability
);
router.delete('/:id', menuController.deleteMenuItem);

export default router;
