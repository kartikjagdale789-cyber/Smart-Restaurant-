import { z } from 'zod';

const cartCustomizationSelectionSchema = z.object({
  groupId: z.string().trim().optional(),
  groupName: z.string().trim().min(1),
  selectedLabels: z.array(z.string().trim()).default([]),
});

export const cartItemInputSchema = z.object({
  menuItemId: z.string().trim().min(1, 'Menu item ID is required'),
  portionName: z.string().trim().optional().default(''),
  spiceLevel: z.string().trim().optional().default(''),
  specialInstructions: z.string().trim().max(300).optional().default(''),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(50),
  customizations: z.array(cartCustomizationSelectionSchema).default([]),
});

export const validateCartSchema = z.object({
  restaurantSlug: z.string().trim().min(1),
  qrToken: z.string().trim().min(10),
  items: z.array(cartItemInputSchema).default([]),
  offerId: z.string().trim().nullable().optional(),
});

export const createCustomerOrderSchema = z.object({
  restaurantSlug: z.string().trim().min(1),
  qrToken: z.string().trim().min(10),
  items: z.array(cartItemInputSchema).min(1, 'Cart cannot be empty'),
  offerId: z.string().trim().nullable().optional(),
  customerName: z.string().trim().max(100).optional().default(''),
  specialInstructions: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const customerRazorpayVerifySchema = z.object({
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
});
