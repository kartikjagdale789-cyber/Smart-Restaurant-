import * as menuService from '../services/menuService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createMenuItem = asyncHandler(async (req, res) => {
  const item = await menuService.createMenuItem(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Menu item created successfully.',
    data: { item },
  });
});

export const listMenuItems = asyncHandler(async (req, res) => {
  const result = await menuService.listMenuItems(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Menu items retrieved successfully.',
    data: result,
  });
});

export const getMenuItemById = asyncHandler(async (req, res) => {
  const item = await menuService.getMenuItemById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Menu item retrieved successfully.',
    data: { item },
  });
});

export const updateMenuItem = asyncHandler(async (req, res) => {
  const item = await menuService.updateMenuItem(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Menu item updated successfully.',
    data: { item },
  });
});

export const updateMenuItemAvailability = asyncHandler(async (req, res) => {
  const item = await menuService.updateMenuItemAvailability(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Menu item availability updated.',
    data: { item },
  });
});

export const deleteMenuItem = asyncHandler(async (req, res) => {
  const result = await menuService.deleteMenuItem(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Menu item deleted successfully.',
    data: result,
  });
});
