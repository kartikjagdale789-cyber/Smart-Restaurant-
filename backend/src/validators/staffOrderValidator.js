import { z } from 'zod';

export const rejectOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Rejection reason must be at least 3 characters')
    .max(300, 'Rejection reason cannot exceed 300 characters'),
});

export const updateOrderPrioritySchema = z.object({
  priority: z.enum(['Normal', 'High', 'Urgent']),
});

export const cancelOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason must be at least 3 characters')
    .max(300, 'Cancellation reason cannot exceed 300 characters')
    .optional()
    .default('Cancelled by staff'),
});
