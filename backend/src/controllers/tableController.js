import * as tableService from '../services/tableService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createTable = asyncHandler(async (req, res) => {
  const table = await tableService.createTable(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Table and unique QR code created successfully.',
    data: { table },
  });
});

export const listTables = asyncHandler(async (req, res) => {
  const tables = await tableService.listTables(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Tables retrieved successfully.',
    data: { tables },
  });
});

export const updateTable = asyncHandler(async (req, res) => {
  const table = await tableService.updateTable(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Table updated successfully.',
    data: { table },
  });
});

export const deleteTable = asyncHandler(async (req, res) => {
  const result = await tableService.deleteTable(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Table deleted successfully.',
    data: result,
  });
});

export const generateTableQr = asyncHandler(async (req, res) => {
  const qr = await tableService.generateTableQr(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'New QR code generated successfully. Previous QR code is now invalid.',
    data: qr,
  });
});

export const getTableQr = asyncHandler(async (req, res) => {
  const qr = await tableService.getTableQr(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: qr.qrRevoked ? 'QR code has been revoked.' : 'QR code retrieved successfully.',
    data: qr,
  });
});

export const revokeTableQr = asyncHandler(async (req, res) => {
  const table = await tableService.revokeTableQr(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'QR code revoked successfully.',
    data: { table },
  });
});
