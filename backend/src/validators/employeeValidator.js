import { z } from 'zod';
import { ALL_ROLES } from '../config/roles.js';
import { EMPLOYEE_DEPARTMENTS, EMPLOYMENT_STATUSES } from '../models/EmployeeProfile.js';

export const createEmployeeSchema = z
  .object({
    userId: z.string().trim().optional(),
    fullName: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email('Valid email required').optional(),
    phone: z.string().trim().min(5).max(25).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').optional(),
    role: z.enum(ALL_ROLES).optional(),
    employeeCode: z.string().trim().min(2).max(30).optional(),
    department: z.enum(EMPLOYEE_DEPARTMENTS).default('General'),
    designation: z.string().trim().max(80).optional().default(''),
    address: z.string().trim().max(250).optional().default(''),
    joiningDate: z.string().trim().optional(),
    employmentStatus: z.enum(EMPLOYMENT_STATUSES).default('active'),
    notes: z.string().trim().max(400).optional().default(''),
    restaurantId: z.string().trim().optional(),
  })
  .refine(
    (data) =>
      Boolean(data.userId) ||
      Boolean(data.fullName && data.email && data.phone && data.password && data.role),
    {
      message:
        'Provide either an existing userId or fullName, email, phone, password, and role.',
    }
  );

export const updateEmployeeSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(5).max(25).optional(),
    role: z.enum(ALL_ROLES).optional(),
    employeeCode: z.string().trim().min(2).max(30).optional(),
    department: z.enum(EMPLOYEE_DEPARTMENTS).optional(),
    designation: z.string().trim().max(80).optional(),
    address: z.string().trim().max(250).optional(),
    joiningDate: z.string().trim().optional(),
    employmentStatus: z.enum(EMPLOYMENT_STATUSES).optional(),
    notes: z.string().trim().max(400).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const toggleEmployeeStatusSchema = z.object({
  employmentStatus: z.enum(EMPLOYMENT_STATUSES),
});

export const checkInSchema = z.object({
  employeeUserId: z.string().trim().optional(),
  notes: z.string().trim().max(300).optional().default(''),
});

export const checkOutSchema = z.object({
  employeeUserId: z.string().trim().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createShiftSchema = z.object({
  employeeUserId: z.string().trim().min(1, 'Employee is required'),
  title: z.string().trim().min(2).max(80).default('Regular Shift'),
  dateKey: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Shift date must be YYYY-MM-DD'),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:mm'),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'End time must be HH:mm'),
  notes: z.string().trim().max(300).optional().default(''),
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional().default('scheduled'),
  restaurantId: z.string().trim().optional(),
});

export const updateShiftSchema = createShiftSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for shift update',
  });

export const assignStaffSchema = z.object({
  assignedTableIds: z.array(z.string().trim()).optional(),
  assignedStationIds: z.array(z.string().trim()).optional(),
});
