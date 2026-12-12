import * as staffOrderService from '../services/staffOrderService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listStaffOrders = asyncHandler(async (req, res) => {
  const result = await staffOrderService.listStaffOrders(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Orders retrieved successfully.',
    data: result,
  });
});

export const getStaffOrderById = asyncHandler(async (req, res) => {
  const order = await staffOrderService.getStaffOrderById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order retrieved successfully.',
    data: { order },
  });
});

export const acceptOrder = asyncHandler(async (req, res) => {
  const meta = {};
  const order = await staffOrderService.acceptOrder(req.user, req.params.id, meta);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order accepted by staff.',
    data: {
      order,
      stockWarnings: meta.warnings || [],
      stockConsumption: meta.consumption || null,
    },
  });
});

export const rejectOrder = asyncHandler(async (req, res) => {
  const order = await staffOrderService.rejectOrder(
    req.user,
    req.params.id,
    req.body.reason
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order rejected.',
    data: { order },
  });
});

export const sendToKitchen = asyncHandler(async (req, res) => {
  const result = await staffOrderService.sendOrderToKitchen(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: result.alreadyForwarded
      ? 'Order was already forwarded to the kitchen.'
      : 'Order forwarded to kitchen stations.',
    data: result,
  });
});

export const markOrderServed = asyncHandler(async (req, res) => {
  const order = await staffOrderService.markOrderServed(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order marked as served.',
    data: { order },
  });
});

export const updateOrderPriority = asyncHandler(async (req, res) => {
  const order = await staffOrderService.updateOrderPriority(
    req.user,
    req.params.id,
    req.body.priority
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Order priority updated to ${req.body.priority}.`,
    data: { order },
  });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const result = await staffOrderService.cancelOrder(
    req.user,
    req.params.id,
    req.body?.reason
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Order cancelled and any deducted stock has been reversed.',
    data: result,
  });
});
