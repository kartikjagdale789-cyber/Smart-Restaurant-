import { z } from 'zod';

const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;

const settingsSchema = z
  .object({
    timezone: z.string().trim().min(2).max(60).optional(),
    taxEnabled: z.boolean().optional(),
    defaultTaxRate: z.number().min(0).max(50).optional(),
    cgstRate: z.number().min(0).max(25).optional(),
    sgstRate: z.number().min(0).max(25).optional(),
    serviceChargeEnabled: z.boolean().optional(),
    serviceChargeRate: z.number().min(0).max(30).optional(),
    roundingMode: z.enum(['two_decimals', 'nearest_integer']).optional(),
    invoicePrefix: z.string().trim().min(1).max(10).optional(),
    orderNotifications: z.boolean().optional(),
    lowStockAlerts: z.boolean().optional(),
    insufficientStockPolicy: z.enum(['block', 'allow_shortage']).optional(),
    reservationSlotMinutes: z.coerce.number().int().min(30).max(360).optional(),
  })
  .optional();

export const createRestaurantSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name must be at least 2 characters').max(120),
  logo: z.string().trim().max(500).optional().or(z.literal('')),
  email: z.string().trim().email('Please provide a valid restaurant email').toLowerCase(),
  phone: z.string().trim().regex(phoneRegex, 'Please provide a valid phone number'),
  address: z.string().trim().min(3, 'Address is required').max(250),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  country: z.string().trim().min(2, 'Country is required').max(80).default('India'),
  gstNumber: z.string().trim().max(20).optional().or(z.literal('')),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD']).default('INR'),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  ownerId: z.string().trim().optional(),
  settings: settingsSchema,
});

export const updateRestaurantSchema = createRestaurantSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  { message: 'At least one field must be provided for update' }
);
