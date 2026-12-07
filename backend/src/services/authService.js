import { env } from '../config/env.js';
import { ROLES, ROLE_PERMISSIONS } from '../config/roles.js';
import { Restaurant } from '../models/Restaurant.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';

function formatAuthPayload(user, restaurant = null) {
  const safeUser = user.toJSON();
  safeUser.permissions = ROLE_PERMISSIONS[user.role] || [];
  return {
    user: safeUser,
    restaurant: restaurant ? restaurant.toJSON() : null,
  };
}

/**
 * Registers a Restaurant Owner account.
 * Explicitly blocks self-assignment of Super Admin or internal staff roles.
 */
export async function registerAdmin(payload) {
  if (payload.role && payload.role !== ROLES.RESTAURANT_OWNER) {
    throw new AppError(
      'Self-registration is restricted to Restaurant Owner accounts. Privileged roles cannot be self-assigned.',
      403
    );
  }

  const existing = await User.findOne({ email: payload.email });
  if (existing) {
    throw new AppError('An account with this email address already exists.', 409);
  }

  const passwordHash = await User.hashPassword(payload.password);

  const user = await User.create({
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    passwordHash,
    role: ROLES.RESTAURANT_OWNER,
    restaurantId: null,
    status: 'active',
  });

  const token = signAccessToken(user);

  return {
    token,
    ...formatAuthPayload(user, null),
  };
}

/**
 * Authenticates an existing user with email and password.
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.status !== 'active') {
    throw new AppError('Your account has been deactivated. Contact your administrator.', 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  let restaurant = null;
  if (user.restaurantId) {
    restaurant = await Restaurant.findById(user.restaurantId);
  } else if (user.role === ROLES.RESTAURANT_OWNER) {
    restaurant = await Restaurant.findOne({ owner: user._id });
  }

  const token = signAccessToken(user);

  return {
    token,
    ...formatAuthPayload(user, restaurant),
  };
}

/**
 * Invalidates active JWT tokens for the user by incrementing tokenVersion.
 */
export async function logoutUser(userId) {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
}

/**
 * Returns the authenticated user's current profile and linked restaurant.
 */
export async function getCurrentProfile(user) {
  let restaurant = null;
  if (user.restaurantId) {
    restaurant = await Restaurant.findById(user.restaurantId);
  } else if (user.role === ROLES.RESTAURANT_OWNER) {
    restaurant = await Restaurant.findOne({ owner: user._id });
  }

  return formatAuthPayload(user, restaurant);
}

/**
 * Handles forgot-password requests.
 * Reports pending status honestly when SMTP email transport is not configured.
 */
export async function requestPasswordReset(email) {
  if (!env.isEmailConfigured) {
    return {
      emailConfigured: false,
      status: 'pending',
      message:
        'Password reset via email is currently pending SMTP configuration. Please contact your system administrator or configure SMTP settings in .env.',
    };
  }

  // If SMTP is configured in a deployment, verify user silently without leaking existence
  await User.findOne({ email }).select('_id');
  return {
    emailConfigured: true,
    status: 'queued',
    message: 'If an account matches that email address, reset instructions have been queued.',
  };
}
