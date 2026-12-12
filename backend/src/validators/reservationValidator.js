import { z } from 'zod';
import { RESERVATION_STATUSES } from '../models/Reservation.js';

export const createReservationSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required').max(120),
  customerPhone: z.string().trim().min(5, 'Customer phone is required').max(25),
  guestCount: z.coerce.number().int().min(1, 'At least 1 guest required').max(50),
  dateKey: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  timeSlot: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm'),
  durationMinutes: z.coerce.number().int().min(30).max(360).optional(),
  tableId: z.string().trim().min(1, 'Table selection is required'),
  specialRequests: z.string().trim().max(500).optional().default(''),
  status: z.enum(['PENDING', 'CONFIRMED']).optional().default('PENDING'),
  restaurantId: z.string().trim().optional(),
});

export const updateReservationSchema = z
  .object({
    customerName: z.string().trim().min(2).max(120).optional(),
    customerPhone: z.string().trim().min(5).max(25).optional(),
    guestCount: z.coerce.number().int().min(1).max(50).optional(),
    dateKey: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    timeSlot: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
    durationMinutes: z.coerce.number().int().min(30).max(360).optional(),
    tableId: z.string().trim().min(1).optional(),
    specialRequests: z.string().trim().max(500).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateReservationStatusSchema = z.object({
  status: z.enum(RESERVATION_STATUSES),
});
