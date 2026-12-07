import { z } from 'zod';
import { ALLERGEN_OPTIONS, FOOD_TYPES, SPICE_LEVELS } from '../models/MenuItem.js';

const portionSizeSchema = z.object({
  name: z.string().trim().min(1, 'Portion name is required').max(50),
  price: z.coerce.number().min(0, 'Portion price cannot be negative'),
  isDefault: z.boolean().default(false),
});

const customizationOptionSchema = z.object({
  label: z.string().trim().min(1, 'Option label is required').max(80),
  additionalPrice: z.coerce.number().min(0).default(0),
});

const customizationGroupSchema = z
  .object({
    name: z.string().trim().min(1, 'Group name is required').max(80),
    required: z.boolean().default(false),
    minSelections: z.coerce.number().int().min(0).default(0),
    maxSelections: z.coerce.number().int().min(1).default(1),
    options: z.array(customizationOptionSchema).min(1, 'Customization group needs at least 1 option'),
  })
  .refine((g) => g.maxSelections >= g.minSelections, {
    message: 'maxSelections must be greater than or equal to minSelections',
  });

const availabilitySchema = z.object({
  status: z.enum(['available', 'unavailable', 'disabled']).default('available'),
  isAvailable: z.boolean().default(true),
  scheduleEnabled: z.boolean().default(false),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').optional(),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').optional(),
});

export const createMenuItemSchema = z
  .object({
    categoryId: z.string().trim().min(1, 'Category is required'),
    name: z.string().trim().min(2, 'Dish name must be at least 2 characters').max(120),
    shortDescription: z.string().trim().max(200).optional().or(z.literal('')),
    description: z.string().trim().max(1000).optional().or(z.literal('')),
    images: z.array(z.string().trim().max(1000)).default([]),
    price: z.coerce.number().min(0, 'Price cannot be negative'),
    discountedPrice: z.coerce.number().min(0).nullable().optional(),
    foodType: z.enum(FOOD_TYPES).default('veg'),
    ingredients: z.array(z.string().trim().min(1).max(80)).default([]),
    allergens: z.array(z.enum(ALLERGEN_OPTIONS)).default([]),
    allergenVerified: z.boolean().default(false),
    spiceLevel: z.enum(SPICE_LEVELS).default('Mild'),
    spiceLevels: z.array(z.enum(SPICE_LEVELS)).default([]),
    portionSizes: z.array(portionSizeSchema).default([]),
    customizationGroups: z.array(customizationGroupSchema).default([]),
    preparationTime: z.coerce.number().int().min(1).max(240).default(15),
    kitchenStationId: z.string().trim().max(80).default('Main Kitchen'),
    availability: availabilitySchema.optional(),
    isFeatured: z.boolean().default(false),
    isBestseller: z.boolean().default(false),
    restaurantId: z.string().trim().optional(),
  })
  .refine(
    (item) =>
      item.discountedPrice === null ||
      item.discountedPrice === undefined ||
      item.discountedPrice <= item.price,
    { message: 'Discounted price cannot exceed regular price', path: ['discountedPrice'] }
  );

export const updateMenuItemSchema = z
  .object({
    categoryId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    shortDescription: z.string().trim().max(200).optional().or(z.literal('')),
    description: z.string().trim().max(1000).optional().or(z.literal('')),
    images: z.array(z.string().trim().max(1000)).optional(),
    price: z.coerce.number().min(0).optional(),
    discountedPrice: z.coerce.number().min(0).nullable().optional(),
    foodType: z.enum(FOOD_TYPES).optional(),
    ingredients: z.array(z.string().trim().min(1).max(80)).optional(),
    allergens: z.array(z.enum(ALLERGEN_OPTIONS)).optional(),
    allergenVerified: z.boolean().optional(),
    spiceLevel: z.enum(SPICE_LEVELS).optional(),
    spiceLevels: z.array(z.enum(SPICE_LEVELS)).optional(),
    portionSizes: z.array(portionSizeSchema).optional(),
    customizationGroups: z.array(customizationGroupSchema).optional(),
    preparationTime: z.coerce.number().int().min(1).max(240).optional(),
    kitchenStationId: z.string().trim().max(80).optional(),
    availability: availabilitySchema.optional(),
    isFeatured: z.boolean().optional(),
    isBestseller: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateAvailabilitySchema = z.object({
  status: z.enum(['available', 'unavailable', 'disabled']),
  isAvailable: z.boolean().optional(),
  scheduleEnabled: z.boolean().optional(),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').optional(),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').optional(),
});
