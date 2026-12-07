import { z } from 'zod';
import { PAYMENT_METHODS } from '../models/Payment.js';
import { cartItemInputSchema } from './customerValidator.js';

export const createPosOrderSchema = z.object({
  tableId: z.string().trim().nullable().optional().or(z.literal('')),
  customerName: z.string().trim().max(100).optional().default(''),
  specialInstructions: z.string().trim().max(500).optional().default(''),
  items: z.array(cartItemInputSchema).min(1, 'Order must contain at least one item'),
  sendToKitchen: z.boolean().default(false),
});

export const updatePosOrderItemsSchema = z.object({
  items: z.array(cartItemInputSchema).min(1, 'Order must contain at least one item'),
  specialInstructions: z.string().trim().max(500).optional(),
});

export const applyDiscountSchema = z.object({
  discountType: z.enum(['fixed', 'percentage']).default('fixed'),
  discountValue: z.coerce.number().min(0, 'Discount cannot be negative'),
  reason: z.string().trim().max(200).optional().default(''),
});

const paymentLegSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  upiReference: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(300).optional().default(''),
});

export const recordPaymentSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS).optional(),
    amount: z.coerce.number().positive().optional(),
    upiReference: z.string().trim().max(100).optional().default(''),
    notes: z.string().trim().max(300).optional().default(''),
    payments: z.array(paymentLegSchema).min(1).optional(),
    idempotencyKey: z.string().trim().max(100).optional(),
  })
  .refine((data) => Boolean(data.payments?.length) || Boolean(data.method && data.amount), {
    message: 'Provide either a single payment (method + amount) or a split payments array',
  });

export const razorpayVerifySchema = z.object({
  invoiceId: z.string().trim().min(1),
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
  amount: z.coerce.number().positive().optional(),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const createRefundSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be greater than zero'),
  reason: z.string().trim().min(3, 'Refund reason must be at least 3 characters').max(300),
});
