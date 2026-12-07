import { ROLES } from '../config/roles.js';
import { KitchenStation } from '../models/KitchenStation.js';
import { Notification } from '../models/Notification.js';
import { emitNotificationEvent } from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { resolveScopedRestaurantId } from '../utils/tenantScope.js';

export async function createNotification({
  restaurantId,
  recipientId = null,
  recipientRole = null,
  stationId = null,
  type,
  title,
  message,
  relatedOrderId = null,
  relatedTicketId = null,
}) {
  const notification = await Notification.create({
    restaurantId,
    recipientId,
    recipientRole,
    stationId,
    type,
    title,
    message,
    relatedOrderId,
    relatedTicketId,
  });

  emitNotificationEvent(restaurantId, {
    recipientRole,
    stationId,
    notification,
  });

  return notification;
}

function buildNotificationVisibilityFilter(actor, restaurantId, assignedStationIds = []) {
  const orConditions = [{ recipientId: actor._id }, { recipientRole: 'all' }];

  if ([ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(actor.role)) {
    orConditions.push(
      { recipientRole: 'staff' },
      { recipientRole: 'manager' },
      { recipientRole: 'kitchen' }
    );
  } else if (actor.role === ROLES.WAITER || actor.role === ROLES.CASHIER) {
    orConditions.push({ recipientRole: 'staff' });
  } else if (actor.role === ROLES.KITCHEN_STAFF) {
    if (assignedStationIds.length > 0) {
      orConditions.push({ stationId: { $in: assignedStationIds } });
    }
  }

  return {
    restaurantId,
    $or: orConditions,
  };
}

export async function listNotifications(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));

  let assignedStationIds = [];
  if (actor.role === ROLES.KITCHEN_STAFF) {
    const stations = await KitchenStation.find({
      restaurantId,
      assignedEmployees: actor._id,
    }).select('_id');
    assignedStationIds = stations.map((s) => s._id);
  }

  const filter = buildNotificationVisibilityFilter(actor, restaurantId, assignedStationIds);
  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit);

  const actorIdStr = actor._id.toString();
  const formatted = notifications.map((n) => {
    const obj = n.toJSON();
    const readByUser =
      n.isRead || (n.readBy || []).some((uid) => uid.toString() === actorIdStr);
    return {
      ...obj,
      isRead: readByUser,
    };
  });

  const unreadCount = formatted.filter((n) => !n.isRead).length;

  return {
    notifications: formatted,
    unreadCount,
  };
}

export async function markNotificationRead(actor, notificationId) {
  const restaurantId = resolveScopedRestaurantId(actor);
  const notification = await Notification.findOne({
    _id: notificationId,
    restaurantId,
  });
  if (!notification) {
    throw new AppError('Notification not found.', 404);
  }

  await Notification.findByIdAndUpdate(notificationId, {
    $addToSet: { readBy: actor._id },
    ...(notification.recipientId?.toString() === actor._id.toString()
      ? { $set: { isRead: true } }
      : {}),
  });

  return { notificationId, isRead: true };
}

export async function markAllNotificationsRead(actor) {
  const restaurantId = resolveScopedRestaurantId(actor);
  let assignedStationIds = [];
  if (actor.role === ROLES.KITCHEN_STAFF) {
    const stations = await KitchenStation.find({
      restaurantId,
      assignedEmployees: actor._id,
    }).select('_id');
    assignedStationIds = stations.map((s) => s._id);
  }

  const filter = buildNotificationVisibilityFilter(actor, restaurantId, assignedStationIds);
  await Notification.updateMany(filter, {
    $addToSet: { readBy: actor._id },
  });
  await Notification.updateMany(
    { restaurantId, recipientId: actor._id },
    { $set: { isRead: true } }
  );

  return { updated: true };
}
