import * as paymentService from '../services/paymentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getGatewayStatus = asyncHandler(async (_req, res) => {
  const data = paymentService.getGatewayStatus();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Gateway status retrieved.',
    data,
  });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.recordPayment(
    req.user,
    req.params.invoiceId,
    req.body
  );
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Payment already recorded for this request.'
      : 'Payment recorded successfully.',
    data: result,
  });
});

export const createRazorpayOrder = asyncHandler(async (req, res) => {
  const result = await paymentService.createRazorpayOrder(
    req.user,
    req.params.invoiceId,
    req.body?.amount || null
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Razorpay order created.',
    data: result,
  });
});

export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyRazorpayPayment(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Razorpay payment verified and recorded.',
    data: result,
  });
});

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.rawBody || JSON.stringify(req.body);
  const result = await paymentService.handleRazorpayWebhook(rawBody, signature);
  return res.status(200).json(result);
});

export const listPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.listPayments(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Payment history retrieved.',
    data: { payments },
  });
});
