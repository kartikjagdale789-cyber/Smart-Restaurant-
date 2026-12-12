import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Reservation } from '../models/Reservation.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { emitStaffEvent } from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { getDateKeyInTimeZone, zonedDateTimeToUtc } from '../utils/timezoneTime.js';
import { recordActivity } from './activityLogService.js';
import { createNotification } from './notificationService.js';

function generateReservationNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RES-${y}${m}${d}-${rand}`;
}

async function getRestaurantTzConfig(restaurantId) {
  const restaurant = await Restaurant.findById(restaurantId).select('settings name');
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }
  return {
    timezone: restaurant.settings?.timezone || 'Asia/Kolkata',
    defaultSlotMinutes: restaurant.settings?.reservationSlotMinutes || 90,
  };
}

async function syncTableReservedStatusSafely(restaurantId, tableId, timezone) {
  const table = await RestaurantTable.findOne({ _id: tableId, restaurantId });
  if (!table) return;

  // Never clobber an active dining or cleaning table
  if (['occupied', 'cleaning'].includes(table.status)) return;

  const todayKey = getDateKeyInTimeZone(new Date(), timezone);
  const confirmedTodayCount = await Reservation.countDocuments({
    restaurantId,
    tableId: table._id,
    dateKey: todayKey,
    status: 'CONFIRMED',
  });

  if (confirmedTodayCount > 0 && table.status === 'available') {
    await RestaurantTable.findOneAndUpdate(
      { _id: table._id, status: 'available' },
      { $set: { status: 'reserved' } }
    );
  } else if (confirmedTodayCount === 0 && table.status === 'reserved') {
    await RestaurantTable.findOneAndUpdate(
      { _id: table._id, status: 'reserved' },
      { $set: { status: 'available' } }
    );
  }
}

async function ensureNoOverlappingReservation({
  restaurantId,
  tableId,
  startAt,
  endAt,
  excludeReservationId = null,
}) {
  const filter = {
    restaurantId,
    tableId,
    status: { $in: ['PENDING', 'CONFIRMED'] },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };
  if (excludeReservationId) {
    filter._id = { $ne: excludeReservationId };
  }

  const conflict = await Reservation.findOne(filter);
  if (conflict) {
    throw new AppError(
      `Table '${conflict.tableNumber}' already has an overlapping ${conflict.status} reservation (${conflict.reservationNumber}) at ${conflict.timeSlot} on ${conflict.dateKey}.`,
      409
    );
  }
}

export async function getTableAvailability(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const { timezone, defaultSlotMinutes } = await getRestaurantTzConfig(restaurantId);

  const dateKey = query.dateKey || getDateKeyInTimeZone(new Date(), timezone);
  const timeSlot = query.timeSlot || '19:00';
  const durationMinutes = Number(query.durationMinutes) || defaultSlotMinutes;
  const guestCount = Number(query.guestCount) || 1;

  const startAt = zonedDateTimeToUtc(dateKey, timeSlot, timezone);
  const endAt = new Date(startAt.getTime() + durationMinutes * 60000);

  const [tables, overlapping] = await Promise.all([
    RestaurantTable.find({ restaurantId }).sort({ section: 1, tableNumber: 1 }),
    Reservation.find({
      restaurantId,
      status: { $in: ['PENDING', 'CONFIRMED'] },
      startAt: { $lt: endAt },
      endAt: { $gt: startAt },
    }).select('tableId reservationNumber timeSlot customerName status'),
  ]);

  const conflictMap = new Map();
  for (const r of overlapping) {
    conflictMap.set(r.tableId.toString(), r);
  }

  return {
    timezone,
    dateKey,
    timeSlot,
    durationMinutes,
    tables: tables.map((t) => {
      const conflict = conflictMap.get(t._id.toString()) || null;
      const capacityOk = t.seatingCapacity >= guestCount;
      return {
        ...t.toJSON(),
        isAvailableForSlot: !conflict && capacityOk,
        capacityOk,
        conflictingReservation: conflict,
      };
    }),
  };
}

export async function listReservations(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const { timezone } = await getRestaurantTzConfig(restaurantId);
  const todayKey = getDateKeyInTimeZone(new Date(), timezone);

  const filter = { restaurantId };
  if (query.dateKey) filter.dateKey = query.dateKey;
  if (query.status) filter.status = query.status;
  if (query.tableId && mongoose.Types.ObjectId.isValid(query.tableId)) {
    filter.tableId = query.tableId;
  }
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { reservationNumber: regex },
      { customerName: regex },
      { customerPhone: regex },
      { tableNumber: regex },
    ];
  }

  const [reservations, todayAll, totalCount] = await Promise.all([
    Reservation.find(filter)
      .populate('tableId', 'tableNumber seatingCapacity section status')
      .populate('createdBy', 'fullName role')
      .sort({ dateKey: -1, startAt: 1 })
      .limit(150),
    Reservation.find({ restaurantId, dateKey: todayKey }).select('status'),
    Reservation.countDocuments({ restaurantId }),
  ]);

  return {
    reservations,
    todayKey,
    timezone,
    summary: {
      totalReservations: totalCount,
      todayTotal: todayAll.length,
      todayPending: todayAll.filter((r) => r.status === 'PENDING').length,
      todayConfirmed: todayAll.filter((r) => r.status === 'CONFIRMED').length,
      todayCancelled: todayAll.filter((r) => r.status === 'CANCELLED').length,
    },
  };
}

export async function getReservationById(actor, reservationId) {
  if (!mongoose.Types.ObjectId.isValid(reservationId)) {
    throw new AppError('Invalid reservation ID.', 400);
  }
  const reservation = await Reservation.findById(reservationId)
    .populate('tableId', 'tableNumber seatingCapacity section status')
    .populate('createdBy', 'fullName role');

  if (!reservation) {
    throw new AppError('Reservation not found.', 404);
  }
  assertSameTenant(actor, reservation.restaurantId);
  return reservation;
}

export async function createReservation(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const { timezone, defaultSlotMinutes } = await getRestaurantTzConfig(restaurantId);

  if (!mongoose.Types.ObjectId.isValid(payload.tableId)) {
    throw new AppError('Invalid table ID.', 400);
  }
  const table = await RestaurantTable.findOne({ _id: payload.tableId, restaurantId });
  if (!table) {
    throw new AppError('Selected table does not belong to this restaurant.', 404);
  }
  if (Number(payload.guestCount) > table.seatingCapacity) {
    throw new AppError(
      `Guest count (${payload.guestCount}) exceeds Table ${table.tableNumber} seating capacity (${table.seatingCapacity}).`,
      400
    );
  }

  const durationMinutes = Number(payload.durationMinutes) || defaultSlotMinutes;
  const startAt = zonedDateTimeToUtc(payload.dateKey, payload.timeSlot, timezone);
  const endAt = new Date(startAt.getTime() + durationMinutes * 60000);

  await ensureNoOverlappingReservation({
    restaurantId,
    tableId: table._id,
    startAt,
    endAt,
  });

  const reservation = await Reservation.create({
    restaurantId,
    reservationNumber: generateReservationNumber(),
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    guestCount: Number(payload.guestCount),
    dateKey: payload.dateKey,
    timeSlot: payload.timeSlot,
    durationMinutes,
    startAt,
    endAt,
    tableId: table._id,
    tableNumber: table.tableNumber,
    specialRequests: payload.specialRequests || '',
    status: payload.status || 'PENDING',
    createdBy: actor._id,
    updatedBy: actor._id,
  });

  await syncTableReservedStatusSafely(restaurantId, table._id, timezone);

  await createNotification({
    restaurantId,
    recipientRole: 'staff',
    type: 'reservation_created',
    title: `Reservation ${reservation.reservationNumber}`,
    message: `Table ${table.tableNumber} reserved for ${reservation.customerName} (${reservation.guestCount} guests) on ${reservation.dateKey} at ${reservation.timeSlot}.`,
  });

  emitStaffEvent(restaurantId, 'reservation:updated', { reservation });

  await recordActivity({
    restaurantId,
    actor,
    action: 'RESERVATION_CREATED',
    entityType: 'reservation',
    entityId: reservation._id,
    summary: `Created reservation ${reservation.reservationNumber} for ${reservation.customerName} on Table ${table.tableNumber}.`,
  });

  return getReservationById(actor, reservation._id);
}

export async function updateReservation(actor, reservationId, payload) {
  const reservation = await Reservation.findById(reservationId);
  if (!reservation) {
    throw new AppError('Reservation not found.', 404);
  }
  assertSameTenant(actor, reservation.restaurantId);

  if (['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(reservation.status)) {
    throw new AppError(
      `Cannot edit a reservation with status '${reservation.status}'.`,
      400
    );
  }

  const { timezone } = await getRestaurantTzConfig(reservation.restaurantId);
  const oldTableId = reservation.tableId.toString();

  const targetTableId = payload.tableId || oldTableId;
  if (!mongoose.Types.ObjectId.isValid(targetTableId)) {
    throw new AppError('Invalid table ID.', 400);
  }
  const table = await RestaurantTable.findOne({
    _id: targetTableId,
    restaurantId: reservation.restaurantId,
  });
  if (!table) {
    throw new AppError('Selected table does not belong to this restaurant.', 404);
  }

  const nextGuestCount =
    payload.guestCount !== undefined ? Number(payload.guestCount) : reservation.guestCount;
  if (nextGuestCount > table.seatingCapacity) {
    throw new AppError(
      `Guest count (${nextGuestCount}) exceeds Table ${table.tableNumber} seating capacity (${table.seatingCapacity}).`,
      400
    );
  }

  const nextDateKey = payload.dateKey || reservation.dateKey;
  const nextTimeSlot = payload.timeSlot || reservation.timeSlot;
  const nextDuration =
    payload.durationMinutes !== undefined
      ? Number(payload.durationMinutes)
      : reservation.durationMinutes;

  const startAt = zonedDateTimeToUtc(nextDateKey, nextTimeSlot, timezone);
  const endAt = new Date(startAt.getTime() + nextDuration * 60000);

  await ensureNoOverlappingReservation({
    restaurantId: reservation.restaurantId,
    tableId: table._id,
    startAt,
    endAt,
    excludeReservationId: reservation._id,
  });

  if (payload.customerName !== undefined) reservation.customerName = payload.customerName;
  if (payload.customerPhone !== undefined) reservation.customerPhone = payload.customerPhone;
  if (payload.specialRequests !== undefined) {
    reservation.specialRequests = payload.specialRequests;
  }
  reservation.guestCount = nextGuestCount;
  reservation.dateKey = nextDateKey;
  reservation.timeSlot = nextTimeSlot;
  reservation.durationMinutes = nextDuration;
  reservation.startAt = startAt;
  reservation.endAt = endAt;
  reservation.tableId = table._id;
  reservation.tableNumber = table.tableNumber;
  reservation.updatedBy = actor._id;
  await reservation.save();

  await syncTableReservedStatusSafely(reservation.restaurantId, table._id, timezone);
  if (oldTableId !== table._id.toString()) {
    await syncTableReservedStatusSafely(reservation.restaurantId, oldTableId, timezone);
  }

  emitStaffEvent(reservation.restaurantId, 'reservation:updated', { reservation });

  await recordActivity({
    restaurantId: reservation.restaurantId,
    actor,
    action: 'RESERVATION_UPDATED',
    entityType: 'reservation',
    entityId: reservation._id,
    summary: `Updated reservation ${reservation.reservationNumber} (Table ${table.tableNumber}).`,
  });

  return getReservationById(actor, reservation._id);
}

export async function updateReservationStatus(actor, reservationId, nextStatus) {
  const reservation = await Reservation.findById(reservationId);
  if (!reservation) {
    throw new AppError('Reservation not found.', 404);
  }
  assertSameTenant(actor, reservation.restaurantId);

  const { timezone } = await getRestaurantTzConfig(reservation.restaurantId);

  // If re-confirming from PENDING, verify no conflicting reservation took the slot
  if (nextStatus === 'CONFIRMED' && reservation.status !== 'CONFIRMED') {
    await ensureNoOverlappingReservation({
      restaurantId: reservation.restaurantId,
      tableId: reservation.tableId,
      startAt: reservation.startAt,
      endAt: reservation.endAt,
      excludeReservationId: reservation._id,
    });
  }

  reservation.status = nextStatus;
  reservation.updatedBy = actor._id;
  await reservation.save();

  await syncTableReservedStatusSafely(reservation.restaurantId, reservation.tableId, timezone);

  emitStaffEvent(reservation.restaurantId, 'reservation:updated', { reservation });

  await recordActivity({
    restaurantId: reservation.restaurantId,
    actor,
    action: `RESERVATION_${nextStatus}`,
    entityType: 'reservation',
    entityId: reservation._id,
    summary: `Marked reservation ${reservation.reservationNumber} as ${nextStatus}.`,
  });

  return getReservationById(actor, reservation._id);
}

export async function deleteReservation(actor, reservationId) {
  const reservation = await Reservation.findById(reservationId);
  if (!reservation) {
    throw new AppError('Reservation not found.', 404);
  }
  assertSameTenant(actor, reservation.restaurantId);

  const { timezone } = await getRestaurantTzConfig(reservation.restaurantId);
  const { restaurantId, tableId, reservationNumber } = reservation;
  await reservation.deleteOne();
  await syncTableReservedStatusSafely(restaurantId, tableId, timezone);

  await recordActivity({
    restaurantId,
    actor,
    action: 'RESERVATION_DELETED',
    entityType: 'reservation',
    summary: `Deleted reservation ${reservationNumber}.`,
  });

  return { deletedId: reservationId };
}
