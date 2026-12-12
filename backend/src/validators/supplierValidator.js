import { z } from 'zod';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(120),
  contactPerson: z.string().trim().max(100).optional().default(''),
  phone: z.string().trim().min(5, 'Phone number is required').max(25),
  email: z.string().trim().email('Valid email required').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().default(''),
  gstin: z.string().trim().max(20).optional().default(''),
  suppliedIngredientIds: z.array(z.string().trim()).optional().default([]),
  notes: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
  restaurantId: z.string().trim().optional(),
});

export const updateSupplierSchema = createSupplierSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const toggleSupplierStatusSchema = z.object({
  isActive: z.boolean(),
});

const purchaseItemInputSchema = z.object({
  ingredientId: z.string().trim().min(1, 'Ingredient is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit: z.enum(ALLOWED_UNITS).optional(),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative'),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().trim().min(1, 'Supplier is required'),
  items: z.array(purchaseItemInputSchema).min(1, 'At least one ingredient item is required'),
  purchaseDate: z.string().trim().optional(),
  invoiceNumber: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(120).optional(),
  restaurantId: z.string().trim().optional(),
});
