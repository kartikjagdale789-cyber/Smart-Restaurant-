import * as posService from '../services/posService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getWorkspace = asyncHandler(async (req, res) => {
  const data = await posService.getPosWorkspace(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'POS workspace loaded.',
    data,
  });
});

export const listOrders = asyncHandler(async (req, res) => {
  const orders = await posService.listPosOrders(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'POS orders retrieved.',
    data: { orders },
  });
});

export const createOrder = asyncHandler(async (req, res) => {
  const order = await posService.createPosOrder(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'POS order created successfully.',
    data: { order },
  });
});

export const updateOrderItems = asyncHandler(async (req, res) => {
  const order = await posService.updatePosOrderItems(
    req.user,
    req.params.orderId,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order items updated.',
    data: { order },
  });
});

export const applyDiscount = asyncHandler(async (req, res) => {
  const order = await posService.applyDiscountToOrder(
    req.user,
    req.params.orderId,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Discount applied to order.',
    data: { order },
  });
});

export const applySessionDiscount = asyncHandler(async (req, res) => {
  const billingSession = await posService.applyDiscountToBillingSession(
    req.user,
    req.params.sessionId,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Discount applied to combined table bill.',
    data: { billingSession },
  });
});
