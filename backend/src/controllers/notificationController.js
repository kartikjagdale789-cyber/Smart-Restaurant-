import * as notificationService from '../services/notificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listNotifications(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notifications retrieved successfully.',
    data: result,
  });
});

export const markRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markNotificationRead(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notification marked as read.',
    data: result,
  });
});

export const markAllRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllNotificationsRead(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'All notifications marked as read.',
    data: result,
  });
});
