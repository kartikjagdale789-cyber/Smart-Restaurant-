import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ROLES, ROLE_RANK } from '../config/roles.js';
import { Attendance } from '../models/Attendance.js';
import { EmployeeActivityLog } from '../models/EmployeeActivityLog.js';
import { EmployeeProfile } from '../models/EmployeeProfile.js';
import { KitchenStation } from '../models/KitchenStation.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { Shift } from '../models/Shift.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { getDateKeyInTimeZone, timeStringToMinutes } from '../utils/timezoneTime.js';
import { recordActivity } from './activityLogService.js';
import { createUser as createAuthUser, updateUser as updateAuthUser } from './userService.js';

function defaultDepartmentForRole(role) {
  if (role === ROLES.RESTAURANT_OWNER || role === ROLES.MANAGER) return 'Management';
  if (role === ROLES.WAITER) return 'Front of House';
  if (role === ROLES.KITCHEN_STAFF) return 'Kitchen';
  if (role === ROLES.CASHIER) return 'Billing & POS';
  if (role === ROLES.INVENTORY_MANAGER) return 'Inventory & Procurement';
  return 'General';
}

function generateEmployeeCode() {
  return `EMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function ensureProfilesForRestaurantUsers(restaurantId) {
  const [users, existingProfiles] = await Promise.all([
    User.find({ restaurantId }).select('_id role status createdAt'),
    EmployeeProfile.find({ restaurantId }).select('userId'),
  ]);

  const profiledUserIds = new Set(existingProfiles.map((p) => p.userId.toString()));
  const missingUsers = users.filter((u) => !profiledUserIds.has(u._id.toString()));
  if (missingUsers.length === 0) return;

  for (const user of missingUsers) {
    await EmployeeProfile.findOneAndUpdate(
      { userId: user._id },
      {
        $setOnInsert: {
          restaurantId,
          userId: user._id,
          employeeCode: generateEmployeeCode(),
          department: defaultDepartmentForRole(user.role),
          employmentStatus: user.status === 'inactive' ? 'inactive' : 'active',
          joiningDate: user.createdAt || new Date(),
        },
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }
}

export async function listEmployees(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  await ensureProfilesForRestaurantUsers(restaurantId);

  const restaurant = await Restaurant.findById(restaurantId).select('settings.timezone');
  const todayKey = getDateKeyInTimeZone(new Date(), restaurant?.settings?.timezone);

  const userFilter = { restaurantId };
  if (query.role) userFilter.role = query.role;
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    userFilter.$or = [{ fullName: regex }, { email: regex }, { phone: regex }];
  }

  const [users, profiles, todayAttendance, tables, stations] = await Promise.all([
    User.find(userFilter).sort({ createdAt: -1 }),
    EmployeeProfile.find({ restaurantId }),
    Attendance.find({ restaurantId, dateKey: todayKey }),
    RestaurantTable.find({ restaurantId }).select('_id tableNumber section assignedWaiterId'),
    KitchenStation.find({ restaurantId, isActive: true }).select('_id name assignedEmployees'),
  ]);

  const profileByUserId = new Map(profiles.map((p) => [p.userId.toString(), p]));
  const attendanceByUserId = new Map(
    todayAttendance.map((a) => [a.employeeUserId.toString(), a])
  );

  const tablesByWaiter = new Map();
  for (const t of tables) {
    if (t.assignedWaiterId) {
      const wid = t.assignedWaiterId.toString();
      if (!tablesByWaiter.has(wid)) tablesByWaiter.set(wid, []);
      tablesByWaiter.get(wid).push({ _id: t._id, tableNumber: t.tableNumber, section: t.section });
    }
  }

  const stationsByEmp = new Map();
  for (const st of stations) {
    for (const eid of st.assignedEmployees || []) {
      const idStr = eid.toString();
      if (!stationsByEmp.has(idStr)) stationsByEmp.set(idStr, []);
      stationsByEmp.get(idStr).push({ _id: st._id, name: st.name });
    }
  }

  let employees = users.map((user) => {
    const uid = user._id.toString();
    const profile = profileByUserId.get(uid) || null;
    const att = attendanceByUserId.get(uid) || null;
    const employmentStatus = profile?.employmentStatus || (user.status === 'inactive' ? 'inactive' : 'active');

    return {
      _id: user._id,
      userId: user._id,
      profileId: profile?._id || null,
      employeeCode: profile?.employeeCode || '',
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.status,
      employmentStatus,
      department: profile?.department || defaultDepartmentForRole(user.role),
      designation: profile?.designation || '',
      address: profile?.address || '',
      joiningDate: profile?.joiningDate || user.createdAt,
      notes: profile?.notes || '',
      onDuty: att?.status === 'checked_in',
      todayAttendance: att,
      assignedTables: tablesByWaiter.get(uid) || [],
      assignedStations: stationsByEmp.get(uid) || [],
      createdAt: user.createdAt,
    };
  });

  if (query.department) {
    employees = employees.filter((e) => e.department === query.department);
  }
  if (query.employmentStatus) {
    employees = employees.filter((e) => e.employmentStatus === query.employmentStatus);
  }

  const allUsersCount = await User.countDocuments({ restaurantId });
  const activeCount = profiles.filter((p) => p.employmentStatus === 'active').length;
  const onLeaveCount = profiles.filter((p) => p.employmentStatus === 'on_leave').length;
  const onDutyCount = todayAttendance.filter((a) => a.status === 'checked_in').length;

  return {
    employees,
    summary: {
      totalEmployees: allUsersCount,
      activeEmployees: activeCount,
      onDutyCount,
      onLeaveCount,
    },
    todayKey,
  };
}

export async function getEmployeeById(actor, employeeUserId) {
  const restaurantId = resolveScopedRestaurantId(actor);
  if (!mongoose.Types.ObjectId.isValid(employeeUserId)) {
    throw new AppError('Invalid employee ID.', 400);
  }

  const user = await User.findById(employeeUserId);
  if (!user) {
    throw new AppError('Employee not found.', 404);
  }
  assertSameTenant(actor, user.restaurantId);
  await ensureProfilesForRestaurantUsers(user.restaurantId);

  const [profile, tables, stations, recentAttendance, upcomingShifts, recentActivity] =
    await Promise.all([
      EmployeeProfile.findOne({ userId: user._id }),
      RestaurantTable.find({
        restaurantId: user.restaurantId,
        assignedWaiterId: user._id,
      }).select('_id tableNumber section status'),
      KitchenStation.find({
        restaurantId: user.restaurantId,
        assignedEmployees: user._id,
      }).select('_id name isActive'),
      Attendance.find({
        restaurantId: user.restaurantId,
        employeeUserId: user._id,
      })
        .sort({ dateKey: -1 })
        .limit(15),
      Shift.find({
        restaurantId: user.restaurantId,
        employeeUserId: user._id,
        status: { $ne: 'cancelled' },
      })
        .sort({ dateKey: -1, startMinutes: 1 })
        .limit(15),
      EmployeeActivityLog.find({
        restaurantId: user.restaurantId,
        $or: [{ targetEmployeeId: user._id }, { actorId: user._id }],
      })
        .sort({ createdAt: -1 })
        .limit(20),
    ]);

  return {
    employee: {
      _id: user._id,
      userId: user._id,
      profileId: profile?._id || null,
      employeeCode: profile?.employeeCode || '',
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.status,
      employmentStatus:
        profile?.employmentStatus || (user.status === 'inactive' ? 'inactive' : 'active'),
      department: profile?.department || defaultDepartmentForRole(user.role),
      designation: profile?.designation || '',
      address: profile?.address || '',
      joiningDate: profile?.joiningDate || user.createdAt,
      notes: profile?.notes || '',
      assignedTables: tables,
      assignedStations: stations,
    },
    recentAttendance,
    upcomingShifts,
    recentActivity,
  };
}

export async function createEmployee(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);

  let targetUser;
  if (payload.userId) {
    if (!mongoose.Types.ObjectId.isValid(payload.userId)) {
      throw new AppError('Invalid userId.', 400);
    }
    targetUser = await User.findById(payload.userId);
    if (!targetUser) {
      throw new AppError('Referenced user account not found.', 404);
    }
    assertSameTenant(actor, targetUser.restaurantId);

    const existingProfile = await EmployeeProfile.findOne({ userId: targetUser._id });
    if (existingProfile) {
      throw new AppError('An employee profile already exists for this user.', 409);
    }
  } else {
    targetUser = await createAuthUser(actor, {
      fullName: payload.fullName,
      email: payload.email,
      phone: payload.phone,
      password: payload.password,
      role: payload.role,
      restaurantId,
      status: payload.employmentStatus === 'inactive' ? 'inactive' : 'active',
    });
  }

  const code = (payload.employeeCode || generateEmployeeCode()).toUpperCase();
  const dupCode = await EmployeeProfile.findOne({ restaurantId, employeeCode: code });
  if (dupCode) {
    throw new AppError(`Employee ID '${code}' is already assigned.`, 409);
  }

  await EmployeeProfile.create({
    restaurantId,
    userId: targetUser._id,
    employeeCode: code,
    department: payload.department || defaultDepartmentForRole(targetUser.role),
    designation: payload.designation || '',
    address: payload.address || '',
    joiningDate: payload.joiningDate ? new Date(payload.joiningDate) : new Date(),
    employmentStatus: payload.employmentStatus || 'active',
    notes: payload.notes || '',
  });

  await recordActivity({
    restaurantId,
    actor,
    targetEmployeeId: targetUser._id,
    action: 'EMPLOYEE_CREATED',
    entityType: 'employee',
    entityId: targetUser._id,
    summary: `Added employee ${targetUser.fullName} (${targetUser.role}).`,
  });

  return getEmployeeById(actor, targetUser._id);
}

export async function updateEmployee(actor, employeeUserId, payload) {
  if (!mongoose.Types.ObjectId.isValid(employeeUserId)) {
    throw new AppError('Invalid employee ID.', 400);
  }
  const targetUser = await User.findById(employeeUserId);
  if (!targetUser) {
    throw new AppError('Employee not found.', 404);
  }
  assertSameTenant(actor, targetUser.restaurantId);
  await ensureProfilesForRestaurantUsers(targetUser.restaurantId);

  const userUpdatePayload = {};
  if (payload.fullName !== undefined) userUpdatePayload.fullName = payload.fullName;
  if (payload.email !== undefined) userUpdatePayload.email = payload.email;
  if (payload.phone !== undefined) userUpdatePayload.phone = payload.phone;
  if (payload.role !== undefined) userUpdatePayload.role = payload.role;
  if (payload.employmentStatus !== undefined) {
    userUpdatePayload.status = payload.employmentStatus === 'inactive' ? 'inactive' : 'active';
  }

  if (Object.keys(userUpdatePayload).length > 0) {
    await updateAuthUser(actor, employeeUserId, userUpdatePayload);
  } else if (
    targetUser._id.toString() !== actor._id.toString() &&
    actor.role !== ROLES.SUPER_ADMIN
  ) {
    const actorRank = ROLE_RANK[actor.role] || 0;
    const targetRank = ROLE_RANK[targetUser.role] || 0;
    if (targetRank >= actorRank) {
      throw new AppError(
        'Insufficient privilege to modify an account with equal or higher role.',
        403
      );
    }
  }

  const profile = await EmployeeProfile.findOne({ userId: targetUser._id });
  if (payload.employeeCode && payload.employeeCode.toUpperCase() !== profile.employeeCode) {
    const dupCode = await EmployeeProfile.findOne({
      restaurantId: targetUser.restaurantId,
      _id: { $ne: profile._id },
      employeeCode: payload.employeeCode.toUpperCase(),
    });
    if (dupCode) {
      throw new AppError(`Employee ID '${payload.employeeCode}' is already in use.`, 409);
    }
    profile.employeeCode = payload.employeeCode.toUpperCase();
  }

  if (payload.department !== undefined) profile.department = payload.department;
  if (payload.designation !== undefined) profile.designation = payload.designation;
  if (payload.address !== undefined) profile.address = payload.address;
  if (payload.joiningDate !== undefined) {
    profile.joiningDate = payload.joiningDate ? new Date(payload.joiningDate) : profile.joiningDate;
  }
  if (payload.employmentStatus !== undefined) {
    profile.employmentStatus = payload.employmentStatus;
  }
  if (payload.notes !== undefined) profile.notes = payload.notes;
  await profile.save();

  await recordActivity({
    restaurantId: targetUser.restaurantId,
    actor,
    targetEmployeeId: targetUser._id,
    action: 'EMPLOYEE_UPDATED',
    entityType: 'employee',
    entityId: targetUser._id,
    summary: `Updated employee profile for ${payload.fullName || targetUser.fullName}.`,
  });

  return getEmployeeById(actor, targetUser._id);
}

export async function listAttendance(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const restaurant = await Restaurant.findById(restaurantId).select('settings.timezone');
  const todayKey = getDateKeyInTimeZone(new Date(), restaurant?.settings?.timezone);

  const filter = { restaurantId };
  const canManageAll = [ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(
    actor.role
  );

  if (!canManageAll) {
    filter.employeeUserId = actor._id;
  } else if (query.employeeUserId && mongoose.Types.ObjectId.isValid(query.employeeUserId)) {
    filter.employeeUserId = query.employeeUserId;
  }

  if (query.dateKey) filter.dateKey = query.dateKey;
  if (query.status) filter.status = query.status;

  const records = await Attendance.find(filter)
    .populate('employeeUserId', 'fullName email role status')
    .populate('markedBy', 'fullName role')
    .sort({ dateKey: -1, checkInAt: -1 })
    .limit(200);

  return {
    records,
    todayKey,
  };
}

export async function checkInEmployee(actor, payload = {}) {
  const restaurantId = resolveScopedRestaurantId(actor);
  const canManageAll = [ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(
    actor.role
  );

  let targetUserId = actor._id.toString();
  if (payload.employeeUserId && payload.employeeUserId !== actor._id.toString()) {
    if (!canManageAll) {
      throw new AppError('You can only check in for your own account.', 403);
    }
    if (!mongoose.Types.ObjectId.isValid(payload.employeeUserId)) {
      throw new AppError('Invalid employeeUserId.', 400);
    }
    targetUserId = payload.employeeUserId;
  }

  const targetUser = await User.findOne({ _id: targetUserId, restaurantId });
  if (!targetUser) {
    throw new AppError('Employee does not belong to this restaurant.', 404);
  }
  if (targetUser.status !== 'active') {
    throw new AppError('Inactive employees cannot check in.', 400);
  }

  const restaurant = await Restaurant.findById(restaurantId).select('settings.timezone');
  const dateKey = getDateKeyInTimeZone(new Date(), restaurant?.settings?.timezone);

  const existing = await Attendance.findOne({
    restaurantId,
    employeeUserId: targetUser._id,
    dateKey,
  });
  if (existing) {
    throw new AppError(
      existing.status === 'checked_in'
        ? `${targetUser.fullName} is already checked in for ${dateKey}.`
        : `${targetUser.fullName} has already completed today's check-in/check-out (${dateKey}).`,
      409
    );
  }

  let record;
  try {
    record = await Attendance.create({
      restaurantId,
      employeeUserId: targetUser._id,
      dateKey,
      checkInAt: new Date(),
      status: 'checked_in',
      notes: payload.notes || '',
      markedBy: actor._id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(`Duplicate check-in prevented for ${targetUser.fullName}.`, 409);
    }
    throw err;
  }

  await recordActivity({
    restaurantId,
    actor,
    targetEmployeeId: targetUser._id,
    action: 'ATTENDANCE_CHECK_IN',
    entityType: 'attendance',
    entityId: record._id,
    summary: `${targetUser.fullName} checked in (${dateKey}).`,
  });

  return record.populate('employeeUserId', 'fullName email role');
}

export async function checkOutEmployee(actor, payload = {}) {
  const restaurantId = resolveScopedRestaurantId(actor);
  const canManageAll = [ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(
    actor.role
  );

  let targetUserId = actor._id.toString();
  if (payload.employeeUserId && payload.employeeUserId !== actor._id.toString()) {
    if (!canManageAll) {
      throw new AppError('You can only check out for your own account.', 403);
    }
    if (!mongoose.Types.ObjectId.isValid(payload.employeeUserId)) {
      throw new AppError('Invalid employeeUserId.', 400);
    }
    targetUserId = payload.employeeUserId;
  }

  const targetUser = await User.findOne({ _id: targetUserId, restaurantId });
  if (!targetUser) {
    throw new AppError('Employee does not belong to this restaurant.', 404);
  }

  const activeRecord = await Attendance.findOne({
    restaurantId,
    employeeUserId: targetUser._id,
    status: 'checked_in',
  }).sort({ checkInAt: -1 });

  if (!activeRecord) {
    throw new AppError(
      `No active check-in record found for ${targetUser.fullName}. Please check in first.`,
      400
    );
  }

  const checkOutAt = new Date();
  const workedMinutes = Math.max(
    0,
    Math.round((checkOutAt.getTime() - activeRecord.checkInAt.getTime()) / 60000)
  );

  activeRecord.checkOutAt = checkOutAt;
  activeRecord.workedMinutes = workedMinutes;
  activeRecord.status = 'checked_out';
  if (payload.notes !== undefined) {
    activeRecord.notes = payload.notes;
  }
  await activeRecord.save();

  await recordActivity({
    restaurantId,
    actor,
    targetEmployeeId: targetUser._id,
    action: 'ATTENDANCE_CHECK_OUT',
    entityType: 'attendance',
    entityId: activeRecord._id,
    summary: `${targetUser.fullName} checked out (${workedMinutes} mins worked).`,
  });

  return activeRecord.populate('employeeUserId', 'fullName email role');
}

export async function listShifts(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };

  const canManageAll = [ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(
    actor.role
  );
  if (!canManageAll) {
    filter.employeeUserId = actor._id;
  } else if (query.employeeUserId && mongoose.Types.ObjectId.isValid(query.employeeUserId)) {
    filter.employeeUserId = query.employeeUserId;
  }

  if (query.dateKey) {
    filter.dateKey = query.dateKey;
  } else if (query.from || query.to) {
    filter.dateKey = {};
    if (query.from) filter.dateKey.$gte = query.from;
    if (query.to) filter.dateKey.$lte = query.to;
  }
  if (query.status) {
    filter.status = query.status;
  }

  const shifts = await Shift.find(filter)
    .populate('employeeUserId', 'fullName email role status')
    .sort({ dateKey: 1, startMinutes: 1 });

  return { shifts };
}

export async function createShift(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);

  if (!mongoose.Types.ObjectId.isValid(payload.employeeUserId)) {
    throw new AppError('Invalid employeeUserId.', 400);
  }
  const employee = await User.findOne({ _id: payload.employeeUserId, restaurantId });
  if (!employee) {
    throw new AppError('Employee not found in this restaurant.', 404);
  }
  if (employee.status !== 'active') {
    throw new AppError('Cannot assign shift to an inactive employee.', 400);
  }

  const startMinutes = timeStringToMinutes(payload.startTime);
  const endMinutes = timeStringToMinutes(payload.endTime);
  if (endMinutes <= startMinutes) {
    throw new AppError('Shift end time must be after start time.', 400);
  }

  const conflict = await Shift.findOne({
    restaurantId,
    employeeUserId: employee._id,
    dateKey: payload.dateKey,
    status: { $ne: 'cancelled' },
    startMinutes: { $lt: endMinutes },
    endMinutes: { $gt: startMinutes },
  });
  if (conflict) {
    throw new AppError(
      `Shift conflict: ${employee.fullName} already has a shift (${conflict.startTime}–${conflict.endTime}) on ${payload.dateKey}.`,
      409
    );
  }

  const shift = await Shift.create({
    restaurantId,
    employeeUserId: employee._id,
    title: payload.title || 'Regular Shift',
    dateKey: payload.dateKey,
    startTime: payload.startTime,
    endTime: payload.endTime,
    startMinutes,
    endMinutes,
    notes: payload.notes || '',
    status: payload.status || 'scheduled',
    createdBy: actor._id,
  });

  await recordActivity({
    restaurantId,
    actor,
    targetEmployeeId: employee._id,
    action: 'SHIFT_CREATED',
    entityType: 'shift',
    entityId: shift._id,
    summary: `Scheduled '${shift.title}' for ${employee.fullName} on ${shift.dateKey} (${shift.startTime}–${shift.endTime}).`,
  });

  return shift.populate('employeeUserId', 'fullName email role');
}

export async function updateShift(actor, shiftId, payload) {
  const shift = await Shift.findById(shiftId);
  if (!shift) {
    throw new AppError('Shift not found.', 404);
  }
  assertSameTenant(actor, shift.restaurantId);

  const nextEmployeeId = payload.employeeUserId || shift.employeeUserId.toString();
  const nextDateKey = payload.dateKey || shift.dateKey;
  const nextStartTime = payload.startTime || shift.startTime;
  const nextEndTime = payload.endTime || shift.endTime;
  const nextStatus = payload.status || shift.status;

  if (payload.employeeUserId) {
    const emp = await User.findOne({
      _id: payload.employeeUserId,
      restaurantId: shift.restaurantId,
    });
    if (!emp) {
      throw new AppError('Employee not found in this restaurant.', 404);
    }
  }

  const startMinutes = timeStringToMinutes(nextStartTime);
  const endMinutes = timeStringToMinutes(nextEndTime);
  if (endMinutes <= startMinutes) {
    throw new AppError('Shift end time must be after start time.', 400);
  }

  if (nextStatus !== 'cancelled') {
    const conflict = await Shift.findOne({
      restaurantId: shift.restaurantId,
      _id: { $ne: shift._id },
      employeeUserId: nextEmployeeId,
      dateKey: nextDateKey,
      status: { $ne: 'cancelled' },
      startMinutes: { $lt: endMinutes },
      endMinutes: { $gt: startMinutes },
    });
    if (conflict) {
      throw new AppError(
        `Conflicting shift already scheduled (${conflict.startTime}–${conflict.endTime}) on ${nextDateKey}.`,
        409
      );
    }
  }

  shift.employeeUserId = nextEmployeeId;
  shift.dateKey = nextDateKey;
  shift.startTime = nextStartTime;
  shift.endTime = nextEndTime;
  shift.startMinutes = startMinutes;
  shift.endMinutes = endMinutes;
  shift.status = nextStatus;
  if (payload.title !== undefined) shift.title = payload.title;
  if (payload.notes !== undefined) shift.notes = payload.notes;
  await shift.save();

  await recordActivity({
    restaurantId: shift.restaurantId,
    actor,
    targetEmployeeId: shift.employeeUserId,
    action: 'SHIFT_UPDATED',
    entityType: 'shift',
    entityId: shift._id,
    summary: `Updated shift '${shift.title}' on ${shift.dateKey} (${shift.startTime}–${shift.endTime}).`,
  });

  return shift.populate('employeeUserId', 'fullName email role');
}

export async function deleteShift(actor, shiftId) {
  const shift = await Shift.findById(shiftId);
  if (!shift) {
    throw new AppError('Shift not found.', 404);
  }
  assertSameTenant(actor, shift.restaurantId);
  await shift.deleteOne();
  return { deletedId: shiftId };
}

/**
 * Assigns an employee to dining tables (Waiter assignment) and/or Kitchen Stations (Phase 3 reuse).
 */
export async function updateEmployeeAssignments(actor, employeeUserId, payload = {}) {
  if (!mongoose.Types.ObjectId.isValid(employeeUserId)) {
    throw new AppError('Invalid employee ID.', 400);
  }
  const employee = await User.findById(employeeUserId);
  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }
  assertSameTenant(actor, employee.restaurantId);

  const restaurantId = employee.restaurantId;

  if (Array.isArray(payload.assignedTableIds)) {
    const uniqueTableIds = [...new Set(payload.assignedTableIds)];
    for (const tid of uniqueTableIds) {
      if (!mongoose.Types.ObjectId.isValid(tid)) {
        throw new AppError('Invalid table ID in assignedTableIds.', 400);
      }
    }
    const validTables = await RestaurantTable.find({
      _id: { $in: uniqueTableIds },
      restaurantId,
    }).select('_id');
    if (validTables.length !== uniqueTableIds.length) {
      throw new AppError('All assigned tables must belong to your restaurant.', 400);
    }

    await RestaurantTable.updateMany(
      { restaurantId, assignedWaiterId: employee._id, _id: { $nin: uniqueTableIds } },
      { $set: { assignedWaiterId: null } }
    );
    if (uniqueTableIds.length > 0) {
      await RestaurantTable.updateMany(
        { restaurantId, _id: { $in: uniqueTableIds } },
        { $set: { assignedWaiterId: employee._id } }
      );
    }
  }

  if (Array.isArray(payload.assignedStationIds)) {
    const uniqueStationIds = [...new Set(payload.assignedStationIds)];
    for (const sid of uniqueStationIds) {
      if (!mongoose.Types.ObjectId.isValid(sid)) {
        throw new AppError('Invalid kitchen station ID in assignedStationIds.', 400);
      }
    }
    const validStations = await KitchenStation.find({
      _id: { $in: uniqueStationIds },
      restaurantId,
    }).select('_id');
    if (validStations.length !== uniqueStationIds.length) {
      throw new AppError('All assigned kitchen stations must belong to your restaurant.', 400);
    }

    await KitchenStation.updateMany(
      { restaurantId, assignedEmployees: employee._id, _id: { $nin: uniqueStationIds } },
      { $pull: { assignedEmployees: employee._id } }
    );
    if (uniqueStationIds.length > 0) {
      await KitchenStation.updateMany(
        { restaurantId, _id: { $in: uniqueStationIds } },
        { $addToSet: { assignedEmployees: employee._id } }
      );
    }
  }

  await recordActivity({
    restaurantId,
    actor,
    targetEmployeeId: employee._id,
    action: 'STAFF_ASSIGNMENT_UPDATED',
    entityType: 'employee',
    entityId: employee._id,
    summary: `Updated table/station assignments for ${employee.fullName}.`,
  });

  return getEmployeeById(actor, employee._id.toString());
}

export async function listActivityLogs(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));

  const filter = { restaurantId };
  if (query.employeeUserId && mongoose.Types.ObjectId.isValid(query.employeeUserId)) {
    filter.$or = [
      { targetEmployeeId: query.employeeUserId },
      { actorId: query.employeeUserId },
    ];
  }
  if (query.action) {
    filter.action = query.action;
  }

  const logs = await EmployeeActivityLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit);

  return { logs };
}
