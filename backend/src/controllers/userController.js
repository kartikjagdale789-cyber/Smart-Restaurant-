import * as userService from '../services/userService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created successfully.',
    data: { user },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const result = await userService.listUsers(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Users retrieved successfully.',
    data: result,
  });
});

export const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User retrieved successfully.',
    data: { user },
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User updated successfully.',
    data: { user },
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateUserStatus(req.user, req.params.id, req.body.status);
  return sendSuccess(res, {
    statusCode: 200,
    message: `User ${user.status === 'active' ? 'activated' : 'deactivated'} successfully.`,
    data: { user },
  });
});
