import * as recipeService from '../services/recipeService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listRecipes = asyncHandler(async (req, res) => {
  const result = await recipeService.listRecipes(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Recipes retrieved successfully.',
    data: result,
  });
});

export const getRecipeById = asyncHandler(async (req, res) => {
  const recipe = await recipeService.getRecipeById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Recipe retrieved successfully.',
    data: { recipe },
  });
});

export const createRecipe = asyncHandler(async (req, res) => {
  const recipe = await recipeService.createRecipe(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Recipe created successfully.',
    data: { recipe },
  });
});

export const updateRecipe = asyncHandler(async (req, res) => {
  const recipe = await recipeService.updateRecipe(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Recipe updated successfully.',
    data: { recipe },
  });
});

export const deleteRecipe = asyncHandler(async (req, res) => {
  const result = await recipeService.deleteRecipe(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Recipe deleted successfully.',
    data: result,
  });
});
