import mongoose from 'mongoose';
import { Ingredient } from '../models/Ingredient.js';
import { MenuItem } from '../models/MenuItem.js';
import { Recipe } from '../models/Recipe.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { areUnitsCompatible, convertQuantity, roundQty } from '../utils/unitConverter.js';
import { recordActivity } from './activityLogService.js';

async function validateMenuItemAndIngredients(restaurantId, menuItemId, ingredients = [], excludeRecipeId = null) {
  if (!mongoose.Types.ObjectId.isValid(menuItemId)) {
    throw new AppError('Invalid menu item ID.', 400);
  }
  const menuItem = await MenuItem.findOne({ _id: menuItemId, restaurantId });
  if (!menuItem) {
    throw new AppError('Linked menu item not found in your restaurant.', 404);
  }

  const duplicateQuery = { restaurantId, menuItemId };
  if (excludeRecipeId) duplicateQuery._id = { $ne: excludeRecipeId };
  const duplicateRecipe = await Recipe.findOne(duplicateQuery);
  if (duplicateRecipe) {
    throw new AppError(
      `A recipe already exists for menu item '${menuItem.name}'. Edit the existing recipe instead.`,
      409
    );
  }

  const seenIds = new Set();
  const validatedIngredients = [];

  for (const item of ingredients) {
    if (!mongoose.Types.ObjectId.isValid(item.ingredientId)) {
      throw new AppError('Invalid ingredient reference in recipe.', 400);
    }
    if (seenIds.has(item.ingredientId.toString())) {
      throw new AppError(
        'Duplicate ingredient entry in recipe. Combine quantities into a single row.',
        400
      );
    }
    seenIds.add(item.ingredientId.toString());

    const ingredient = await Ingredient.findOne({
      _id: item.ingredientId,
      restaurantId,
    });
    if (!ingredient) {
      throw new AppError(
        'All recipe ingredients must exist in your restaurant inventory.',
        400
      );
    }
    if (!areUnitsCompatible(item.unit, ingredient.unit)) {
      throw new AppError(
        `Unit '${item.unit}' is incompatible with '${ingredient.name}' stock unit '${ingredient.unit}'.`,
        400
      );
    }

    const qty = Number(item.quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      throw new AppError(`Quantity for '${ingredient.name}' must be greater than zero.`, 400);
    }

    validatedIngredients.push({
      ingredientId: ingredient._id,
      quantity: roundQty(qty, 4),
      unit: item.unit,
    });
  }

  return { menuItem, validatedIngredients };
}

function enrichRecipeWithCost(recipeDoc) {
  const recipe = typeof recipeDoc.toJSON === 'function' ? recipeDoc.toJSON() : { ...recipeDoc };
  let estimatedCost = 0;

  const enrichedIngredients = (recipe.ingredients || []).map((row) => {
    const ing = row.ingredientId;
    let lineCost = 0;
    if (ing && typeof ing === 'object' && ing.unit) {
      try {
        const qtyInStockUnit = convertQuantity(row.quantity, row.unit, ing.unit);
        lineCost = roundQty(qtyInStockUnit * Number(ing.purchasePrice || 0), 2);
      } catch {
        lineCost = 0;
      }
    }
    estimatedCost = roundQty(estimatedCost + lineCost, 2);
    return {
      ...row,
      estimatedLineCost: lineCost,
    };
  });

  return {
    ...recipe,
    ingredients: enrichedIngredients,
    estimatedIngredientCost: estimatedCost,
  };
}

export async function listRecipes(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ recipeName: regex }, { description: regex }];
  }

  const [recipes, allMenuItems, allRecipes] = await Promise.all([
    Recipe.find(filter)
      .populate('menuItemId', 'name price categoryId image availability.status')
      .populate('ingredients.ingredientId', 'name unit availableQuantity minStockLevel purchasePrice stockStatus')
      .sort({ createdAt: -1 }),
    MenuItem.find({ restaurantId, 'availability.status': { $ne: 'disabled' } })
      .select('name price image categoryId')
      .sort({ name: 1 }),
    Recipe.find({ restaurantId }).select('menuItemId'),
  ]);

  const configuredMenuIds = new Set(allRecipes.map((r) => r.menuItemId.toString()));
  const unconfiguredMenuItems = allMenuItems.filter(
    (m) => !configuredMenuIds.has(m._id.toString())
  );

  return {
    recipes: recipes.map(enrichRecipeWithCost),
    unconfiguredMenuItems,
    summary: {
      totalRecipes: allRecipes.length,
      configuredMenuCount: configuredMenuIds.size,
      missingRecipeDishesCount: unconfiguredMenuItems.length,
    },
  };
}

export async function getRecipeById(actor, recipeId) {
  if (!mongoose.Types.ObjectId.isValid(recipeId)) {
    throw new AppError('Invalid recipe ID.', 400);
  }
  const recipe = await Recipe.findById(recipeId)
    .populate('menuItemId', 'name price categoryId image availability.status')
    .populate('ingredients.ingredientId', 'name unit availableQuantity minStockLevel purchasePrice stockStatus');

  if (!recipe) {
    throw new AppError('Recipe not found.', 404);
  }
  assertSameTenant(actor, recipe.restaurantId);
  return enrichRecipeWithCost(recipe);
}

export async function createRecipe(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const { menuItem, validatedIngredients } = await validateMenuItemAndIngredients(
    restaurantId,
    payload.menuItemId,
    payload.ingredients
  );

  const recipe = await Recipe.create({
    restaurantId,
    menuItemId: menuItem._id,
    recipeName: payload.recipeName,
    description: payload.description || '',
    ingredients: validatedIngredients,
    preparationInstructions: payload.preparationInstructions || '',
    estimatedPrepTime: payload.estimatedPrepTime ?? 15,
    isActive: payload.isActive ?? true,
    createdBy: actor._id,
    updatedBy: actor._id,
  });

  await recordActivity({
    restaurantId,
    actor,
    action: 'RECIPE_CREATED',
    entityType: 'recipe',
    entityId: recipe._id,
    summary: `Created recipe '${recipe.recipeName}' for '${menuItem.name}'.`,
  });

  return getRecipeById(actor, recipe._id);
}

export async function updateRecipe(actor, recipeId, payload) {
  const existing = await Recipe.findById(recipeId);
  if (!existing) {
    throw new AppError('Recipe not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  const targetMenuItemId = payload.menuItemId || existing.menuItemId.toString();
  const targetIngredients = payload.ingredients || existing.ingredients;

  const { menuItem, validatedIngredients } = await validateMenuItemAndIngredients(
    existing.restaurantId,
    targetMenuItemId,
    targetIngredients,
    existing._id
  );

  if (payload.recipeName !== undefined) existing.recipeName = payload.recipeName;
  if (payload.description !== undefined) existing.description = payload.description;
  if (payload.preparationInstructions !== undefined) {
    existing.preparationInstructions = payload.preparationInstructions;
  }
  if (payload.estimatedPrepTime !== undefined) {
    existing.estimatedPrepTime = payload.estimatedPrepTime;
  }
  if (payload.isActive !== undefined) existing.isActive = payload.isActive;
  existing.menuItemId = menuItem._id;
  existing.ingredients = validatedIngredients;
  existing.updatedBy = actor._id;

  await existing.save();

  await recordActivity({
    restaurantId: existing.restaurantId,
    actor,
    action: 'RECIPE_UPDATED',
    entityType: 'recipe',
    entityId: existing._id,
    summary: `Updated recipe '${existing.recipeName}'.`,
  });

  return getRecipeById(actor, existing._id);
}

export async function deleteRecipe(actor, recipeId) {
  const existing = await Recipe.findById(recipeId);
  if (!existing) {
    throw new AppError('Recipe not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  await existing.deleteOne();

  await recordActivity({
    restaurantId: existing.restaurantId,
    actor,
    action: 'RECIPE_DELETED',
    entityType: 'recipe',
    entityId: existing._id,
    summary: `Deleted recipe '${existing.recipeName}'.`,
  });

  return { deletedId: recipeId };
}
