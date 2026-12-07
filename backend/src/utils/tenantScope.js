import mongoose from 'mongoose';
import { ROLES } from '../config/roles.js';
import { AppError } from './AppError.js';

/**
 * Resolves and validates the effective restaurantId for tenant-scoped operations.
 */
export function resolveScopedRestaurantId(actor, requestedRestaurantId = null) {
  if (actor.role === ROLES.SUPER_ADMIN) {
    const target = requestedRestaurantId || actor.restaurantId?.toString() || null;
    if (!target) {
      throw new AppError('Please specify a valid restaurantId.', 400);
    }
    if (!mongoose.Types.ObjectId.isValid(target)) {
      throw new AppError('Invalid restaurantId format.', 400);
    }
    return target;
  }

  if (!actor.restaurantId) {
    throw new AppError('Please create your restaurant profile first.', 400);
  }

  if (requestedRestaurantId && requestedRestaurantId !== actor.restaurantId.toString()) {
    throw new AppError('Access denied: cross-restaurant access is prohibited.', 403);
  }

  return actor.restaurantId.toString();
}

export function assertSameTenant(actor, resourceRestaurantId) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (
    !actor.restaurantId ||
    !resourceRestaurantId ||
    actor.restaurantId.toString() !== resourceRestaurantId.toString()
  ) {
    throw new AppError('Access denied: resource belongs to another restaurant.', 403);
  }
}
