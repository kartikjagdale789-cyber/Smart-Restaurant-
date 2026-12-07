import * as authService from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerAdmin(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully.',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged in successfully.',
    data: result,
  });
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user._id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully.',
    data: null,
  });
});

export const me = asyncHandler(async (req, res) => {
  const profile = await authService.getCurrentProfile(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile retrieved successfully.',
    data: profile,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email);
  return sendSuccess(res, {
    statusCode: 200,
    message: result.message,
    data: result,
  });
});
