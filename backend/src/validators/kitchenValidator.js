import { z } from 'zod';
import { TICKET_PRIORITIES } from '../models/KitchenTicket.js';

export const createStationSchema = z.object({
  name: z.string().trim().min(2, 'Station name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  assignedEmployees: z.array(z.string().trim()).default([]),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  defaultPreparationTime: z.coerce.number().int().min(1).max(180).default(15),
  restaurantId: z.string().trim().optional(),
});

export const updateStationSchema = createStationSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateTicketPrioritySchema = z.object({
  priority: z.enum(TICKET_PRIORITIES),
});
