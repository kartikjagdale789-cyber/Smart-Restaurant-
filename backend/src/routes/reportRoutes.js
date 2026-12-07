import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as reportController from '../controllers/reportController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.VIEW_SALES_REPORTS));

router.get('/sales', reportController.getSalesReport);

export default router;
