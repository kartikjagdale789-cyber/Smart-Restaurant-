import { ROLES } from '../config/roles.js';
import { Restaurant } from '../models/Restaurant.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { ensureDefaultStations } from './kitchenStationService.js';

function assertRestaurantAccess(actor, restaurant) {
  if (actor.role === ROLES.SUPER_ADMIN) return;

  const matchesRestaurantId =
    actor.restaurantId && actor.restaurantId.toString() === restaurant._id.toString();
  const isOwner = restaurant.owner && restaurant.owner.toString() === actor._id.toString();

  if (!matchesRestaurantId && !isOwner) {
    throw new AppError('Access denied: you cannot access another restaurant’s profile.', 403);
  }
}

/**
 * Creates a new restaurant profile and links it to its owner.
 */
export async function createRestaurant(actor, payload) {
  if (actor.role !== ROLES.SUPER_ADMIN && actor.role !== ROLES.RESTAURANT_OWNER) {
    throw new AppError('Only Super Admins or Restaurant Owners can create a restaurant.', 403);
  }

  let ownerUser = actor;

  if (actor.role === ROLES.SUPER_ADMIN && payload.ownerId) {
    const targetOwner = await User.findById(payload.ownerId);
    if (!targetOwner) {
      throw new AppError('Specified restaurant owner user was not found.', 404);
    }
    ownerUser = targetOwner;
  }

  if (actor.role === ROLES.RESTAURANT_OWNER && actor.restaurantId) {
    throw new AppError(
      'Your account is already linked to a restaurant. Please update your existing profile or contact a Super Admin.',
      409
    );
  }

  const { ownerId: _ignoredOwnerId, status: requestedStatus, ...rest } = payload;

  const restaurant = await Restaurant.create({
    ...rest,
    owner: ownerUser._id,
    status: actor.role === ROLES.SUPER_ADMIN && requestedStatus ? requestedStatus : 'active',
  });

  if (!ownerUser.restaurantId) {
    await User.findByIdAndUpdate(ownerUser._id, { restaurantId: restaurant._id });
  }

  await ensureDefaultStations(restaurant._id);

  return restaurant;
}

/**
 * Retrieves the restaurant belonging to the currently authenticated user.
 */
export async function getMyRestaurant(actor) {
  if (actor.restaurantId) {
    const restaurant = await Restaurant.findById(actor.restaurantId).populate(
      'owner',
      'fullName email phone role'
    );
    return restaurant;
  }

  if (actor.role === ROLES.RESTAURANT_OWNER) {
    const restaurant = await Restaurant.findOne({ owner: actor._id }).populate(
      'owner',
      'fullName email phone role'
    );
    return restaurant;
  }

  return null;
}

/**
 * Lists restaurants. Super Admin sees all; other roles see only their own restaurant.
 */
export async function listRestaurants(actor) {
  if (actor.role === ROLES.SUPER_ADMIN) {
    return Restaurant.find()
      .populate('owner', 'fullName email phone')
      .sort({ createdAt: -1 });
  }

  const own = await getMyRestaurant(actor);
  return own ? [own] : [];
}

/**
 * Retrieves a single restaurant by ID with strict tenant isolation.
 */
export async function getRestaurantById(actor, restaurantId) {
  const restaurant = await Restaurant.findById(restaurantId).populate(
    'owner',
    'fullName email phone role'
  );
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  assertRestaurantAccess(actor, restaurant);
  return restaurant;
}

/**
 * Updates a restaurant profile and operational settings.
 */
export async function updateRestaurant(actor, restaurantId, payload) {
  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  assertRestaurantAccess(actor, restaurant);

  if (actor.role !== ROLES.SUPER_ADMIN && actor.role !== ROLES.RESTAURANT_OWNER) {
    throw new AppError('Only Restaurant Owners or Super Admins can modify restaurant settings.', 403);
  }

  const updateData = { ...payload };
  delete updateData.ownerId;

  // Only Super Admin may suspend a restaurant
  if (updateData.status === 'suspended' && actor.role !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only Super Admin can suspend a restaurant.', 403);
  }

  // Merge nested settings rather than replacing unspecified flags
  if (updateData.settings) {
    restaurant.settings = {
      ...restaurant.settings?.toObject?.(),
      ...updateData.settings,
    };
    delete updateData.settings;
  }

  Object.assign(restaurant, updateData);
  await restaurant.save();

  return restaurant.populate('owner', 'fullName email phone role');
}
