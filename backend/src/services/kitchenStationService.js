import mongoose from 'mongoose';
import { ROLES } from '../config/roles.js';
import { DEFAULT_KITCHEN_STATIONS, KitchenStation } from '../models/KitchenStation.js';
import { KitchenTicket } from '../models/KitchenTicket.js';
import { MenuItem } from '../models/MenuItem.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';

/**
 * Ensures the 6 default kitchen stations exist for a restaurant if none are configured yet.
 */
export async function ensureDefaultStations(restaurantId) {
  const count = await KitchenStation.countDocuments({ restaurantId });
  if (count > 0) return;

  try {
    await KitchenStation.insertMany(
      DEFAULT_KITCHEN_STATIONS.map((st) => ({
        ...st,
        restaurantId,
      })),
      { ordered: false }
    );
  } catch (err) {
    // Ignore duplicate key errors from concurrent initialization
    if (err.code !== 11000) throw err;
  }
}

async function validateAssignedEmployees(restaurantId, employeeIds = []) {
  if (!employeeIds || employeeIds.length === 0) return [];
  const uniqueIds = [...new Set(employeeIds)];
  for (const id of uniqueIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid employee ID in assignedEmployees.', 400);
    }
  }
  const matched = await User.find({
    _id: { $in: uniqueIds },
    restaurantId,
    status: 'active',
  }).select('_id role');

  if (matched.length !== uniqueIds.length) {
    throw new AppError(
      'All assigned employees must be active users belonging to this restaurant.',
      400
    );
  }
  return matched.map((u) => u._id);
}

export async function listStations(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  await ensureDefaultStations(restaurantId);

  const filter = { restaurantId };
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  if (actor.role === ROLES.KITCHEN_STAFF) {
    filter.assignedEmployees = actor._id;
  }

  const [stations, ticketStats, menuItems] = await Promise.all([
    KitchenStation.find(filter)
      .populate('assignedEmployees', 'fullName email role status')
      .sort({ isDefault: 1, name: 1 }),
    KitchenTicket.aggregate([
      {
        $match: {
          restaurantId: new mongoose.Types.ObjectId(restaurantId),
          status: { $in: ['NEW', 'ACCEPTED', 'PREPARING', 'READY'] },
        },
      },
      {
        $group: {
          _id: { stationId: '$kitchenStationId', status: '$status' },
          count: { $sum: 1 },
        },
      },
    ]),
    MenuItem.find({ restaurantId, 'availability.status': { $ne: 'disabled' } }).select(
      'name kitchenStationId'
    ),
  ]);

  const countsByStation = new Map();
  for (const row of ticketStats) {
    const sid = row._id.stationId.toString();
    if (!countsByStation.has(sid)) {
      countsByStation.set(sid, { NEW: 0, ACCEPTED: 0, PREPARING: 0, READY: 0 });
    }
    countsByStation.get(sid)[row._id.status] = row.count;
  }

  const allRestaurantStations = await KitchenStation.find({ restaurantId, isActive: true }).select(
    '_id name'
  );
  const validStationKeys = new Set();
  for (const st of allRestaurantStations) {
    validStationKeys.add(st._id.toString());
    validStationKeys.add(st.name.toLowerCase());
  }

  const unassignedDishes = menuItems
    .filter((item) => {
      const ref = String(item.kitchenStationId || '').trim();
      return !ref || (!validStationKeys.has(ref) && !validStationKeys.has(ref.toLowerCase()));
    })
    .map((item) => ({ _id: item._id, name: item.name, kitchenStationId: item.kitchenStationId }));

  return {
    stations: stations.map((st) => ({
      ...st.toJSON(),
      ticketCounts: countsByStation.get(st._id.toString()) || {
        NEW: 0,
        ACCEPTED: 0,
        PREPARING: 0,
        READY: 0,
      },
    })),
    unassignedDishes,
  };
}

export async function createStation(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  await ensureDefaultStations(restaurantId);

  const duplicate = await KitchenStation.findOne({
    restaurantId,
    name: { $regex: new RegExp(`^${payload.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
  });
  if (duplicate) {
    throw new AppError('A kitchen station with this name already exists.', 409);
  }

  const assignedEmployees = await validateAssignedEmployees(
    restaurantId,
    payload.assignedEmployees
  );

  if (payload.isDefault) {
    await KitchenStation.updateMany({ restaurantId }, { $set: { isDefault: false } });
  }

  const station = await KitchenStation.create({
    restaurantId,
    name: payload.name,
    description: payload.description || '',
    assignedEmployees,
    isActive: payload.isActive ?? true,
    isDefault: payload.isDefault ?? false,
    defaultPreparationTime: payload.defaultPreparationTime ?? 15,
  });

  return station.populate('assignedEmployees', 'fullName email role status');
}

export async function updateStation(actor, stationId, payload) {
  const station = await KitchenStation.findById(stationId);
  if (!station) {
    throw new AppError('Kitchen station not found.', 404);
  }
  assertSameTenant(actor, station.restaurantId);

  if (payload.name && payload.name.toLowerCase() !== station.name.toLowerCase()) {
    const duplicate = await KitchenStation.findOne({
      restaurantId: station.restaurantId,
      _id: { $ne: station._id },
      name: { $regex: new RegExp(`^${payload.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (duplicate) {
      throw new AppError('Another kitchen station with this name already exists.', 409);
    }
  }

  if (payload.assignedEmployees !== undefined) {
    station.assignedEmployees = await validateAssignedEmployees(
      station.restaurantId,
      payload.assignedEmployees
    );
    delete payload.assignedEmployees;
  }

  if (payload.isDefault === true) {
    await KitchenStation.updateMany(
      { restaurantId: station.restaurantId, _id: { $ne: station._id } },
      { $set: { isDefault: false } }
    );
  }

  const { restaurantId: _ignored, ...updateData } = payload;
  Object.assign(station, updateData);
  await station.save();

  return station.populate('assignedEmployees', 'fullName email role status');
}

export async function deleteStation(actor, stationId) {
  const station = await KitchenStation.findById(stationId);
  if (!station) {
    throw new AppError('Kitchen station not found.', 404);
  }
  assertSameTenant(actor, station.restaurantId);

  if (station.isDefault) {
    throw new AppError(
      'Cannot delete the default fallback kitchen station. Set another station as default first.',
      400
    );
  }

  const activeTicketCount = await KitchenTicket.countDocuments({
    restaurantId: station.restaurantId,
    kitchenStationId: station._id,
    status: { $in: ['NEW', 'ACCEPTED', 'PREPARING'] },
  });
  if (activeTicketCount > 0) {
    throw new AppError(
      `Cannot delete station with ${activeTicketCount} active kitchen ticket(s).`,
      400
    );
  }

  await station.deleteOne();
  return { deletedId: stationId };
}
