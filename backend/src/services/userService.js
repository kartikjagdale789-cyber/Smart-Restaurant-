import mongoose from 'mongoose';
import { ROLES, ROLE_RANK, getAssignableRoles } from '../config/roles.js';
import { Restaurant } from '../models/Restaurant.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

function resolveTargetRestaurantId(actor, requestedRestaurantId) {
  if (actor.role === ROLES.SUPER_ADMIN) {
    return requestedRestaurantId || actor.restaurantId?.toString() || null;
  }

  if (!actor.restaurantId) {
    throw new AppError(
      'Please create your restaurant profile before managing staff accounts.',
      400
    );
  }

  if (requestedRestaurantId && requestedRestaurantId !== actor.restaurantId.toString()) {
    throw new AppError('Access denied: cannot manage users outside your restaurant.', 403);
  }

  return actor.restaurantId.toString();
}

function assertTenantUserAccess(actor, targetUser) {
  if (actor.role === ROLES.SUPER_ADMIN) return;

  if (
    !actor.restaurantId ||
    !targetUser.restaurantId ||
    actor.restaurantId.toString() !== targetUser.restaurantId.toString()
  ) {
    throw new AppError('Access denied: user belongs to a different restaurant.', 403);
  }
}

function assertCanModifyTargetRole(actor, targetRole) {
  if (actor.role === ROLES.SUPER_ADMIN) {
    if (targetRole === ROLES.SUPER_ADMIN) {
      throw new AppError('Super Admin accounts cannot be modified via staff endpoints.', 403);
    }
    return;
  }

  const actorRank = ROLE_RANK[actor.role] || 0;
  const targetRank = ROLE_RANK[targetRole] || 0;

  if (targetRank >= actorRank) {
    throw new AppError(
      'You do not have sufficient privileges to modify an account with equal or higher role level.',
      403
    );
  }
}

/**
 * Creates a new staff/admin user within the authorized restaurant scope.
 */
export async function createUser(actor, payload) {
  const assignableRoles = getAssignableRoles(actor.role);
  if (!assignableRoles.includes(payload.role)) {
    throw new AppError(
      `Your role is not authorized to assign the '${payload.role}' role.`,
      403
    );
  }

  const restaurantId = resolveTargetRestaurantId(actor, payload.restaurantId);
  if (!restaurantId) {
    throw new AppError('A valid restaurantId is required to create a staff user.', 400);
  }

  if (!mongoose.Types.ObjectId.isValid(restaurantId)) {
    throw new AppError('Invalid restaurantId format.', 400);
  }

  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Target restaurant does not exist.', 404);
  }

  const existing = await User.findOne({ email: payload.email });
  if (existing) {
    throw new AppError('A user with this email address already exists.', 409);
  }

  const passwordHash = await User.hashPassword(payload.password);

  const user = await User.create({
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    passwordHash,
    role: payload.role,
    restaurantId,
    status: payload.status || 'active',
  });

  return user;
}

/**
 * Lists users scoped strictly to the caller's restaurant (or optionally filtered by Super Admin),
 * alongside live aggregate statistics for overview cards.
 */
export async function listUsers(actor, query = {}) {
  const { search = '', role = '', status = '', restaurantId: queryRestaurantId = '' } = query;
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

  const scopeFilter = {};

  if (actor.role === ROLES.SUPER_ADMIN) {
    if (queryRestaurantId) {
      if (!mongoose.Types.ObjectId.isValid(queryRestaurantId)) {
        throw new AppError('Invalid restaurantId filter.', 400);
      }
      scopeFilter.restaurantId = new mongoose.Types.ObjectId(queryRestaurantId);
    }
  } else {
    if (!actor.restaurantId) {
      return {
        users: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
        summary: {
          totalEmployees: 0,
          activeEmployees: 0,
          inactiveEmployees: 0,
          totalRegisteredUsers: 0,
          roleBreakdown: {},
        },
      };
    }
    scopeFilter.restaurantId = actor.restaurantId;
  }

  const listFilter = { ...scopeFilter };

  if (role) {
    listFilter.role = role;
  }

  if (status && ['active', 'inactive'].includes(status)) {
    listFilter.status = status;
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    listFilter.$or = [{ fullName: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total, allScopedUsers] = await Promise.all([
    User.find(listFilter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(listFilter),
    User.find(scopeFilter).select('role status'),
  ]);

  const roleBreakdown = {};
  let activeEmployees = 0;
  let inactiveEmployees = 0;

  for (const item of allScopedUsers) {
    roleBreakdown[item.role] = (roleBreakdown[item.role] || 0) + 1;
    if (item.status === 'active') activeEmployees += 1;
    else inactiveEmployees += 1;
  }

  const totalEmployees = allScopedUsers.filter(
    (u) => u.role !== ROLES.SUPER_ADMIN
  ).length;

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    summary: {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      totalRegisteredUsers: allScopedUsers.length,
      roleBreakdown,
    },
  };
}

/**
 * Fetches a single user with strict restaurant isolation.
 */
export async function getUserById(actor, userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  assertTenantUserAccess(actor, user);
  return user;
}

/**
 * Updates user profile details and/or role with RBAC escalation guards.
 */
export async function updateUser(actor, userId, payload) {
  const targetUser = await User.findById(userId);
  if (!targetUser) {
    throw new AppError('User not found.', 404);
  }

  assertTenantUserAccess(actor, targetUser);

  const isSelf = targetUser._id.toString() === actor._id.toString();

  if (!isSelf) {
    assertCanModifyTargetRole(actor, targetUser.role);
  }

  if (payload.role && payload.role !== targetUser.role) {
    if (isSelf) {
      throw new AppError('You cannot change your own role.', 403);
    }
    const assignableRoles = getAssignableRoles(actor.role);
    if (!assignableRoles.includes(payload.role)) {
      throw new AppError(
        `Your role is not authorized to assign the '${payload.role}' role.`,
        403
      );
    }
  }

  if (payload.status === 'inactive' && isSelf) {
    throw new AppError('You cannot deactivate your own account.', 400);
  }

  if (payload.email && payload.email !== targetUser.email) {
    const duplicate = await User.findOne({ email: payload.email, _id: { $ne: targetUser._id } });
    if (duplicate) {
      throw new AppError('Another user with this email address already exists.', 409);
    }
  }

  if (payload.fullName !== undefined) targetUser.fullName = payload.fullName;
  if (payload.email !== undefined) targetUser.email = payload.email;
  if (payload.phone !== undefined) targetUser.phone = payload.phone;
  if (payload.role !== undefined) targetUser.role = payload.role;
  if (payload.status !== undefined) {
    targetUser.status = payload.status;
    if (payload.status === 'inactive') {
      targetUser.tokenVersion = (targetUser.tokenVersion ?? 0) + 1;
    }
  }
  if (payload.password) {
    targetUser.passwordHash = await User.hashPassword(payload.password);
    targetUser.tokenVersion = (targetUser.tokenVersion ?? 0) + 1;
  }

  await targetUser.save();
  return targetUser;
}

/**
 * Activates or deactivates a user account.
 */
export async function updateUserStatus(actor, userId, status) {
  const targetUser = await User.findById(userId).select('+tokenVersion');
  if (!targetUser) {
    throw new AppError('User not found.', 404);
  }

  assertTenantUserAccess(actor, targetUser);

  if (targetUser._id.toString() === actor._id.toString()) {
    throw new AppError('You cannot deactivate your own account.', 400);
  }

  assertCanModifyTargetRole(actor, targetUser.role);

  targetUser.status = status;
  if (status === 'inactive') {
    targetUser.tokenVersion = (targetUser.tokenVersion ?? 0) + 1;
  }

  await targetUser.save();
  return targetUser;
}
