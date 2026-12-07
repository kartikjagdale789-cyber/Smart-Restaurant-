import * as refundService from '../services/refundService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const processRefund = asyncHandler(async (req, res) => {
  const result = await refundService.processRefund(
    req.user,
    req.params.paymentId,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Refund processed successfully.',
    data: result,
  });
});

export const listRefunds = asyncHandler(async (req, res) => {
  const refunds = await refundService.listRefunds(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Refund history retrieved.',
    data: { refunds },
  });
});
