import { z } from 'zod';
import { ALL_ROLES } from '../config/roles.js';

const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  phone: z.string().trim().regex(phoneRegex, 'Please provide a valid phone number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters'),
  role: z.enum(ALL_ROLES, { errorMap: () => ({ message: 'Invalid role selected' }) }),
  status: z.enum(['active', 'inactive']).default('active'),
  restaurantId: z.string().trim().optional(),
});

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email('Please provide a valid email address').toLowerCase().optional(),
    phone: z.string().trim().regex(phoneRegex, 'Please provide a valid phone number').optional(),
    password: z.string().min(8).max(72).optional(),
    role: z.enum(ALL_ROLES, { errorMap: () => ({ message: 'Invalid role selected' }) }).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'inactive'], {
    errorMap: () => ({ message: 'Status must be either active or inactive' }),
  }),
});
