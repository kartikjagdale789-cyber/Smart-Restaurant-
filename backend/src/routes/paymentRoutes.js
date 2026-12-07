import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as paymentController from '../controllers/paymentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  razorpayVerifySchema,
  recordPaymentSchema,
} from '../validators/posBillingValidator.js';

const router = Router();

// Public Razorpay webhook verified via HMAC signature
router.post('/razorpay/webhook', paymentController.razorpayWebhook);

router.use(authenticate, requirePermissions(PERMISSIONS.OPERATE_POS));

router.get('/gateway-status', paymentController.getGatewayStatus);
router.get('/', paymentController.listPayments);
router.post(
  '/invoices/:invoiceId/record',
  validateBody(recordPaymentSchema),
  paymentController.recordPayment
);
router.post('/invoices/:invoiceId/razorpay/order', paymentController.createRazorpayOrder);
router.post(
  '/razorpay/verify',
  validateBody(razorpayVerifySchema),
  paymentController.verifyRazorpayPayment
);

export default router;
