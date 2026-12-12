import * as employeeService from '../services/employeeService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listEmployees = asyncHandler(async (req, res) => {
  const result = await employeeService.listEmployees(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employees retrieved successfully.',
    data: result,
  });
});

export const getEmployeeById = asyncHandler(async (req, res) => {
  const result = await employeeService.getEmployeeById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee profile retrieved successfully.',
    data: result,
  });
});

export const createEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.createEmployee(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Employee created successfully.',
    data: result,
  });
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.updateEmployee(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee updated successfully.',
    data: result,
  });
});

export const toggleEmployeeStatus = asyncHandler(async (req, res) => {
  const result = await employeeService.updateEmployee(req.user, req.params.id, {
    employmentStatus: req.body.employmentStatus,
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee status updated successfully.',
    data: result,
  });
});

export const listAttendance = asyncHandler(async (req, res) => {
  const result = await employeeService.listAttendance(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Attendance history retrieved successfully.',
    data: result,
  });
});

export const checkIn = asyncHandler(async (req, res) => {
  const record = await employeeService.checkInEmployee(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Check-in recorded successfully.',
    data: { record },
  });
});

export const checkOut = asyncHandler(async (req, res) => {
  const record = await employeeService.checkOutEmployee(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Check-out recorded successfully.',
    data: { record },
  });
});

export const listShifts = asyncHandler(async (req, res) => {
  const result = await employeeService.listShifts(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Shifts retrieved successfully.',
    data: result,
  });
});

export const createShift = asyncHandler(async (req, res) => {
  const shift = await employeeService.createShift(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Shift created successfully.',
    data: { shift },
  });
});

export const updateShift = asyncHandler(async (req, res) => {
  const shift = await employeeService.updateShift(req.user, req.params.shiftId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Shift updated successfully.',
    data: { shift },
  });
});

export const deleteShift = asyncHandler(async (req, res) => {
  const result = await employeeService.deleteShift(req.user, req.params.shiftId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Shift removed successfully.',
    data: result,
  });
});

export const updateAssignments = asyncHandler(async (req, res) => {
  const result = await employeeService.updateEmployeeAssignments(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee assignments updated successfully.',
    data: result,
  });
});

export const listActivityLogs = asyncHandler(async (req, res) => {
  const result = await employeeService.listActivityLogs(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee activity history retrieved successfully.',
    data: result,
  });
});
