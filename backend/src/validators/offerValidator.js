import { z } from 'zod';

const comboConfigSchema = z
  .object({
    buyQuantity: z.coerce.number().int().min(1).default(2),
    getQuantity: z.coerce.number().int().min(1).default(1),
    comboPrice: z.coerce.number().min(0).default(0),
    rewardItemId: z.string().trim().nullable().optional(),
  })
  .nullable()
  .optional();

export const createOfferSchema = z
  .object({
    title: z.string().trim().min(2, 'Offer title must be at least 2 characters').max(120),
    description: z.string().trim().max(500).optional().or(z.literal('')),
    offerType: z.enum(['percentage', 'fixed', 'combo']),
    discountValue: z.coerce.number().min(0, 'Discount value cannot be negative'),
    applicableItems: z.array(z.string().trim()).default([]),
    comboConfig: comboConfigSchema,
    minimumOrderValue: z.coerce.number().min(0).default(0),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isActive: z.boolean().default(true),
    restaurantId: z.string().trim().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  })
  .refine((data) => data.offerType !== 'percentage' || data.discountValue <= 100, {
    message: 'Percentage discount cannot exceed 100%',
    path: ['discountValue'],
  });

export const updateOfferSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional().or(z.literal('')),
    offerType: z.enum(['percentage', 'fixed', 'combo']).optional(),
    discountValue: z.coerce.number().min(0).optional(),
    applicableItems: z.array(z.string().trim()).optional(),
    comboConfig: comboConfigSchema,
    minimumOrderValue: z.coerce.number().min(0).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });
