import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import * as customerController from '../controllers/customerController.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createCustomerOrderSchema,
  customerRazorpayVerifySchema,
  validateCartSchema,
} from '../validators/customerValidator.js';

const router = Router();

const publicOrderingLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.nodeEnv === 'test' ? 2000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this device. Please slow down and try again shortly.',
  },
});

router.use(publicOrderingLimiter);

router.get('/menu/:restaurantSlug/:qrToken', customerController.getCustomerMenu);
router.post('/cart/validate', validateBody(validateCartSchema), customerController.validateCart);
router.post('/orders', validateBody(createCustomerOrderSchema), customerController.placeOrder);
router.get('/billing-session', customerController.getActiveBillingSession);
router.get('/orders', customerController.listSessionOrders);
router.get('/orders/:orderId', customerController.getCustomerOrder);
router.post('/orders/:orderId/pay/razorpay-order', customerController.createCustomerRazorpayOrder);
router.post('/orders/:orderId/pay/cancel-pending', customerController.cancelPendingCheckout);
router.post(
  '/orders/:orderId/pay/razorpay-verify',
  validateBody(customerRazorpayVerifySchema),
  customerController.verifyCustomerRazorpayPayment
);

export default router;
