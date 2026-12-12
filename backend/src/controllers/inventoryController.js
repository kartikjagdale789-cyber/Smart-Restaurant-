import * as inventoryService from '../services/inventoryService.js';
import { getManagementOverview } from '../services/managementOverviewService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getDashboardOverview = asyncHandler(async (req, res) => {
  const data = await getManagementOverview(req.user, req.query.restaurantId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Management overview retrieved successfully.',
    data,
  });
});

export const listIngredients = asyncHandler(async (req, res) => {
  const result = await inventoryService.listIngredients(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ingredients retrieved successfully.',
    data: result,
  });
});

export const getIngredientById = asyncHandler(async (req, res) => {
  const ingredient = await inventoryService.getIngredientById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ingredient retrieved successfully.',
    data: { ingredient },
  });
});

export const createIngredient = asyncHandler(async (req, res) => {
  const ingredient = await inventoryService.createIngredient(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Ingredient created successfully.',
    data: { ingredient },
  });
});

export const updateIngredient = asyncHandler(async (req, res) => {
  const ingredient = await inventoryService.updateIngredient(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ingredient updated successfully.',
    data: { ingredient },
  });
});

export const toggleIngredientStatus = asyncHandler(async (req, res) => {
  const ingredient = await inventoryService.toggleIngredientStatus(
    req.user,
    req.params.id,
    req.body.isActive
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Ingredient ${ingredient.isActive ? 'activated' : 'deactivated'}.`,
    data: { ingredient },
  });
});

export const deleteIngredient = asyncHandler(async (req, res) => {
  const result = await inventoryService.deleteIngredient(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ingredient deleted successfully.',
    data: result,
  });
});

export const getStockAlerts = asyncHandler(async (req, res) => {
  const result = await inventoryService.getStockAlerts(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Stock alerts retrieved successfully.',
    data: result,
  });
});

export const listStockMovements = asyncHandler(async (req, res) => {
  const result = await inventoryService.listStockMovements(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Stock movements retrieved successfully.',
    data: result,
  });
});

export const getIngredientHistory = asyncHandler(async (req, res) => {
  const result = await inventoryService.getIngredientHistory(req.user, req.params.id, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ingredient stock history retrieved successfully.',
    data: result,
  });
});

export const stockIn = asyncHandler(async (req, res) => {
  const result = await inventoryService.stockIn(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Stock in recorded successfully.',
    data: result,
  });
});

export const stockOut = asyncHandler(async (req, res) => {
  const result = await inventoryService.stockOut(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Stock out recorded successfully.',
    data: result,
  });
});

export const adjustStock = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustStock(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Stock adjustment saved successfully.',
    data: result,
  });
});

export const recordWastage = asyncHandler(async (req, res) => {
  const result = await inventoryService.recordWastage(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Wastage deducted and recorded successfully.',
    data: result,
  });
});
