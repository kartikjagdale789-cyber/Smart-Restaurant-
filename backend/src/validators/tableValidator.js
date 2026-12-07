import { z } from 'zod';
import { TABLE_STATUSES } from '../models/RestaurantTable.js';

export const createTableSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(30),
  seatingCapacity: z.coerce.number().int().min(1, 'Minimum capacity is 1').max(50),
  section: z.string().trim().max(60).default('Main Hall'),
  assignedWaiterId: z.string().trim().nullable().optional().or(z.literal('')),
  status: z.enum(TABLE_STATUSES).default('available'),
  restaurantId: z.string().trim().optional(),
});

export const updateTableSchema = createTableSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });
