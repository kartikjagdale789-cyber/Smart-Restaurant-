import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as notificationController from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.VIEW_NOTIFICATIONS));

router.get('/', notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:id/read', notificationController.markRead);

export default router;
