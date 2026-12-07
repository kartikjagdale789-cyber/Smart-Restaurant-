import * as categoryService from '../services/categoryService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Category created successfully.',
    data: { category },
  });
});

export const listCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.listCategories(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Categories retrieved successfully.',
    data: { categories },
  });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Category updated successfully.',
    data: { category },
  });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Category deleted successfully.',
    data: result,
  });
});
