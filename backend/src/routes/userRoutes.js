import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as userController from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  requirePermissions(PERMISSIONS.CREATE_USERS),
  validateBody(createUserSchema),
  userController.createUser
);
router.get('/', requirePermissions(PERMISSIONS.VIEW_USERS), userController.listUsers);
router.get('/:id', requirePermissions(PERMISSIONS.VIEW_USERS), userController.getUserById);
router.put(
  '/:id',
  requirePermissions(PERMISSIONS.UPDATE_USERS),
  validateBody(updateUserSchema),
  userController.updateUser
);
router.patch(
  '/:id/status',
  requirePermissions(PERMISSIONS.TOGGLE_USER_STATUS),
  validateBody(updateUserStatusSchema),
  userController.updateUserStatus
);

export default router;
