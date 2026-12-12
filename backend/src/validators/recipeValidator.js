import { z } from 'zod';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

const recipeIngredientItemSchema = z.object({
  ingredientId: z.string().trim().min(1, 'Ingredient is required'),
  quantity: z.coerce.number().positive('Ingredient quantity must be greater than 0'),
  unit: z.enum(ALLOWED_UNITS, { message: 'Valid measurement unit is required' }),
});

export const createRecipeSchema = z.object({
  recipeName: z.string().trim().min(2, 'Recipe name must be at least 2 characters').max(120),
  menuItemId: z.string().trim().min(1, 'Linked menu item is required'),
  description: z.string().trim().max(500).optional().default(''),
  ingredients: z
    .array(recipeIngredientItemSchema)
    .min(1, 'At least one ingredient is required in a recipe'),
  preparationInstructions: z.string().trim().max(2000).optional().default(''),
  estimatedPrepTime: z.coerce.number().int().min(1).max(600).default(15),
  isActive: z.boolean().optional().default(true),
  restaurantId: z.string().trim().optional(),
});

export const updateRecipeSchema = createRecipeSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });
