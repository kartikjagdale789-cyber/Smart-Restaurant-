import * as billingService from '../services/billingService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const generateInvoice = asyncHandler(async (req, res) => {
  const invoice = await billingService.generateInvoiceForOrder(
    req.user,
    req.params.orderId
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Invoice generated successfully.',
    data: { invoice },
  });
});

export const generateSessionInvoice = asyncHandler(async (req, res) => {
  const invoice = await billingService.generateInvoiceForBillingSession(
    req.user,
    req.params.sessionId
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Combined session invoice generated successfully.',
    data: { invoice },
  });
});

export const listInvoices = asyncHandler(async (req, res) => {
  const data = await billingService.listInvoices(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Invoices retrieved successfully.',
    data,
  });
});

export const getInvoiceById = asyncHandler(async (req, res) => {
  const data = await billingService.getInvoiceById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Invoice retrieved successfully.',
    data,
  });
});
