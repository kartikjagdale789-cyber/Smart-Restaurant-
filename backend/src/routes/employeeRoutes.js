import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as employeeController from '../controllers/employeeController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  assignStaffSchema,
  checkInSchema,
  checkOutSchema,
  createEmployeeSchema,
  createShiftSchema,
  toggleEmployeeStatusSchema,
  updateEmployeeSchema,
  updateShiftSchema,
} from '../validators/employeeValidator.js';

const router = Router();

router.use(authenticate);

// Attendance & Personal Schedule routes (placed before /:id)
router.get(
  '/attendance',
  requirePermissions(PERMISSIONS.SELF_ATTENDANCE),
  employeeController.listAttendance
);
router.post(
  '/attendance/check-in',
  requirePermissions(PERMISSIONS.SELF_ATTENDANCE),
  validateBody(checkInSchema),
  employeeController.checkIn
);
router.post(
  '/attendance/check-out',
  requirePermissions(PERMISSIONS.SELF_ATTENDANCE),
  validateBody(checkOutSchema),
  employeeController.checkOut
);

router.get(
  '/shifts',
  requirePermissions(PERMISSIONS.SELF_ATTENDANCE),
  employeeController.listShifts
);
router.post(
  '/shifts',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(createShiftSchema),
  employeeController.createShift
);
router.put(
  '/shifts/:shiftId',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(updateShiftSchema),
  employeeController.updateShift
);
router.delete(
  '/shifts/:shiftId',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  employeeController.deleteShift
);

router.get(
  '/activity',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  employeeController.listActivityLogs
);

// Employee Management (Owner / Manager / Super Admin only)
router.get(
  '/',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  employeeController.listEmployees
);
router.post(
  '/',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(createEmployeeSchema),
  employeeController.createEmployee
);
router.get(
  '/:id',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  employeeController.getEmployeeById
);
router.put(
  '/:id',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(updateEmployeeSchema),
  employeeController.updateEmployee
);
router.patch(
  '/:id/status',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(toggleEmployeeStatusSchema),
  employeeController.toggleEmployeeStatus
);
router.patch(
  '/:id/assignments',
  requirePermissions(PERMISSIONS.MANAGE_EMPLOYEES),
  validateBody(assignStaffSchema),
  employeeController.updateAssignments
);

export default router;
