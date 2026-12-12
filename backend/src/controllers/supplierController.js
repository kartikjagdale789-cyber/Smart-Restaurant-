import * as supplierService from '../services/supplierService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listSuppliers = asyncHandler(async (req, res) => {
  const result = await supplierService.listSuppliers(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Suppliers retrieved successfully.',
    data: result,
  });
});

export const getSupplierById = asyncHandler(async (req, res) => {
  const supplier = await supplierService.getSupplierById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier retrieved successfully.',
    data: { supplier },
  });
});

export const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.createSupplier(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Supplier added successfully.',
    data: { supplier },
  });
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.updateSupplier(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier updated successfully.',
    data: { supplier },
  });
});

export const toggleSupplierStatus = asyncHandler(async (req, res) => {
  const supplier = await supplierService.toggleSupplierStatus(
    req.user,
    req.params.id,
    req.body.isActive
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Supplier ${supplier.isActive ? 'activated' : 'deactivated'}.`,
    data: { supplier },
  });
});

export const deleteSupplier = asyncHandler(async (req, res) => {
  const result = await supplierService.deleteSupplier(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier deleted successfully.',
    data: result,
  });
});

export const getSupplierPurchases = asyncHandler(async (req, res) => {
  const result = await supplierService.getSupplierPurchases(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier purchase history retrieved successfully.',
    data: result,
  });
});

export const listPurchases = asyncHandler(async (req, res) => {
  const result = await supplierService.listPurchases(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Purchases retrieved successfully.',
    data: result,
  });
});

export const getPurchaseById = asyncHandler(async (req, res) => {
  const purchase = await supplierService.getPurchaseById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Purchase record retrieved successfully.',
    data: { purchase },
  });
});

export const createPurchase = asyncHandler(async (req, res) => {
  const result = await supplierService.createPurchase(req.user, req.body);
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Existing purchase returned (duplicate request prevented).'
      : 'Purchase recorded and inventory stock updated.',
    data: result,
  });
});
