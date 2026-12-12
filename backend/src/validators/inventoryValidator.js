import { z } from 'zod';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

const optionalNonNegNumber = z
  .union([z.coerce.number().min(0), z.literal(''), z.null()])
  .optional()
  .transform((val) => (val === '' || val === undefined || val === null ? null : Number(val)));

export const createIngredientSchema = z.object({
  name: z.string().trim().min(2, 'Ingredient name must be at least 2 characters').max(120),
  category: z.string().trim().min(1).max(80).default('General'),
  description: z.string().trim().max(400).optional().default(''),
  unit: z.enum(ALLOWED_UNITS, { message: 'Select a valid measurement unit' }),
  availableQuantity: z.coerce.number().min(0, 'Available quantity cannot be negative').default(0),
  minStockLevel: z.coerce.number().min(0, 'Minimum stock level cannot be negative').default(0),
  maxStockLevel: optionalNonNegNumber,
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative').default(0),
  supplierId: z.string().trim().nullable().optional().or(z.literal('')),
  storageLocation: z.string().trim().max(120).optional().default(''),
  expiryDate: z.string().trim().nullable().optional().or(z.literal('')),
  isActive: z.boolean().optional().default(true),
  restaurantId: z.string().trim().optional(),
});

export const updateIngredientSchema = createIngredientSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const toggleIngredientStatusSchema = z.object({
  isActive: z.boolean(),
});

export const stockInSchema = z.object({
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit: z.enum(ALLOWED_UNITS).optional(),
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative').optional(),
  supplierId: z.string().trim().nullable().optional().or(z.literal('')),
  purchaseDate: z.string().trim().optional(),
  invoiceNumber: z.string().trim().max(80).optional().default(''),
  reason: z.string().trim().max(300).optional().default('Manual stock replenishment'),
  notes: z.string().trim().max(500).optional().default(''),
});

export const stockOutSchema = z.object({
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit: z.enum(ALLOWED_UNITS).optional(),
  reason: z.string().trim().min(2, 'Reason is required for stock out').max(300),
  notes: z.string().trim().max(500).optional().default(''),
  movementDate: z.string().trim().optional(),
});

export const stockAdjustmentSchema = z.object({
  newQuantity: z.coerce.number().min(0, 'Adjusted quantity cannot be negative'),
  reason: z.string().trim().min(3, 'Adjustment reason is required').max(300),
  notes: z.string().trim().max(500).optional().default(''),
});

export const wastageSchema = z.object({
  quantity: z.coerce.number().positive('Wastage quantity must be greater than 0'),
  unit: z.enum(ALLOWED_UNITS).optional(),
  reason: z.string().trim().min(2, 'Wastage reason is required').max(300),
  wastageDate: z.string().trim().optional(),
  responsibleEmployeeId: z.string().trim().nullable().optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().default(''),
});
