import * as customerService from '../services/customerService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getCustomerMenu = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const data = await customerService.getCustomerMenu(
    req.params.restaurantSlug,
    req.params.qrToken,
    sessionToken
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Digital menu loaded successfully.',
    data,
  });
});

export const validateCart = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const data = await customerService.validateCustomerCart(req.body, sessionToken);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Cart validated successfully.',
    data,
  });
});

export const placeOrder = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const order = await customerService.placeCustomerOrder(req.body, sessionToken);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Order placed and sent for staff verification.',
    data: { order },
  });
});

export const getCustomerOrder = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const order = await customerService.getCustomerOrder(req.params.orderId, sessionToken);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order details retrieved.',
    data: { order },
  });
});

export const listSessionOrders = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const orders = await customerService.listCustomerSessionOrders(sessionToken);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Table session orders retrieved.',
    data: { orders },
  });
});

export const createCustomerRazorpayOrder = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const data = await customerService.createCustomerFullBillRazorpayOrder(
    req.params.orderId,
    sessionToken
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Razorpay checkout order created for full bill.',
    data,
  });
});

export const verifyCustomerRazorpayPayment = asyncHandler(async (req, res) => {
  const sessionToken = req.headers['x-table-session'] || '';
  const data = await customerService.verifyCustomerFullBillRazorpayPayment(
    req.params.orderId,
    req.body,
    sessionToken
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Full bill payment verified and completed.',
    data,
  });
});
