import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as billingController from '../controllers/billingController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.OPERATE_POS));

router.post('/orders/:orderId/invoice', billingController.generateInvoice);
router.post('/sessions/:sessionId/invoice', billingController.generateSessionInvoice);
router.get('/invoices', billingController.listInvoices);
router.get('/invoices/:id', billingController.getInvoiceById);

export default router;
