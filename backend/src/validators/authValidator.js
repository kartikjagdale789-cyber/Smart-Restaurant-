import { z } from 'zod';

const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Please provide a valid phone number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters'),
  // Optional restaurant name during owner signup
  restaurantName: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  // Accepted only to explicitly reject privilege-escalation attempts in authService
  role: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
});
