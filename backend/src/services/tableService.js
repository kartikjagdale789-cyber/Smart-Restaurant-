import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { ROLES } from '../config/roles.js';
import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { TableSession } from '../models/TableSession.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import {
  decryptToken,
  encryptToken,
  generateSecureToken,
  hashToken,
} from '../utils/cryptoTokens.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';

async function ensureRestaurantWithSlug(restaurantId) {
  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }
  if (!restaurant.slug) {
    await restaurant.save();
  }
  return restaurant;
}

async function validateWaiterInRestaurant(restaurantId, waiterId) {
  if (!waiterId) return null;
  if (!mongoose.Types.ObjectId.isValid(waiterId)) {
    throw new AppError('Invalid assigned waiter ID.', 400);
  }
  const waiter = await User.findById(waiterId);
  if (!waiter || waiter.restaurantId?.toString() !== restaurantId.toString()) {
    throw new AppError('Assigned waiter does not belong to this restaurant.', 400);
  }
  return waiter._id;
}

function createQrCredentials() {
  const rawToken = generateSecureToken(24);
  return {
    rawToken,
    qrTokenHash: hashToken(rawToken),
    qrTokenEncrypted: encryptToken(rawToken),
    qrGeneratedAt: new Date(),
    qrRevoked: false,
  };
}

async function buildQrResponse(table, restaurant, rawToken) {
  const qrUrl = `${env.clientUrl.replace(/\/+$/, '')}/menu/${restaurant.slug}/table/${rawToken}`;
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    width: 512,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });

  return {
    table: table.toJSON(),
    restaurant: {
      _id: restaurant._id,
      name: restaurant.name,
      slug: restaurant.slug,
      logo: restaurant.logo,
      phone: restaurant.phone,
      address: restaurant.address,
      city: restaurant.city,
    },
    qrUrl,
    qrDataUrl,
    qrGeneratedAt: table.qrGeneratedAt,
    qrRevoked: table.qrRevoked,
  };
}

export async function createTable(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  await ensureRestaurantWithSlug(restaurantId);

  const duplicate = await RestaurantTable.findOne({
    restaurantId,
    tableNumber: {
      $regex: new RegExp(`^${payload.tableNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    },
  });
  if (duplicate) {
    throw new AppError(`Table '${payload.tableNumber}' already exists.`, 409);
  }

  const assignedWaiterId = await validateWaiterInRestaurant(
    restaurantId,
    payload.assignedWaiterId
  );
  const qrCreds = createQrCredentials();

  const table = await RestaurantTable.create({
    restaurantId,
    tableNumber: payload.tableNumber,
    seatingCapacity: payload.seatingCapacity,
    section: payload.section || 'Main Hall',
    assignedWaiterId,
    status: payload.status || 'available',
    qrTokenHash: qrCreds.qrTokenHash,
    qrTokenEncrypted: qrCreds.qrTokenEncrypted,
    qrGeneratedAt: qrCreds.qrGeneratedAt,
    qrRevoked: false,
  });

  return table.populate('assignedWaiterId', 'fullName role email');
}

export async function listTables(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };

  if (query.status) filter.status = query.status;
  if (query.section) filter.section = query.section;

  const tables = await RestaurantTable.find(filter)
    .populate('assignedWaiterId', 'fullName role email')
    .sort({ section: 1, tableNumber: 1 });

  const tableIds = tables.map((t) => t._id);
  const activeOrders = await Order.find({
    restaurantId,
    tableId: { $in: tableIds },
    orderStatus: { $in: ['pending_verification', 'accepted', 'preparing', 'ready'] },
  })
    .select('tableId orderNumber orderStatus totalAmount createdAt')
    .sort({ createdAt: -1 });

  const activeOrderMap = new Map();
  for (const ord of activeOrders) {
    const key = ord.tableId.toString();
    if (!activeOrderMap.has(key)) {
      activeOrderMap.set(key, ord);
    }
  }

  return tables.map((t) => ({
    ...t.toJSON(),
    hasActiveQr: Boolean(t.qrGeneratedAt && !t.qrRevoked),
    activeOrder: activeOrderMap.get(t._id.toString()) || null,
  }));
}

export async function updateTable(actor, tableId, payload) {
  const table = await RestaurantTable.findById(tableId);
  if (!table) {
    throw new AppError('Table not found.', 404);
  }
  assertSameTenant(actor, table.restaurantId);

  // Waiters can only update table status, not structural info
  if (actor.role === ROLES.WAITER) {
    const keys = Object.keys(payload);
    if (keys.some((k) => k !== 'status')) {
      throw new AppError('Waiters can only update table availability status.', 403);
    }
  }

  if (
    payload.tableNumber &&
    payload.tableNumber.toLowerCase() !== table.tableNumber.toLowerCase()
  ) {
    const duplicate = await RestaurantTable.findOne({
      restaurantId: table.restaurantId,
      _id: { $ne: table._id },
      tableNumber: {
        $regex: new RegExp(`^${payload.tableNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      },
    });
    if (duplicate) {
      throw new AppError(`Table '${payload.tableNumber}' already exists.`, 409);
    }
  }

  if (payload.assignedWaiterId !== undefined) {
    table.assignedWaiterId = await validateWaiterInRestaurant(
      table.restaurantId,
      payload.assignedWaiterId
    );
    delete payload.assignedWaiterId;
  }

  const { restaurantId: _ignored, ...updateData } = payload;
  Object.assign(table, updateData);
  await table.save();

  // If table becomes available or cleaning, close lingering active table sessions
  if (payload.status === 'available' || payload.status === 'cleaning') {
    await TableSession.updateMany(
      { restaurantId: table.restaurantId, tableId: table._id, status: 'active' },
      { $set: { status: 'closed', endedAt: new Date() } }
    );
  }

  return table.populate('assignedWaiterId', 'fullName role email');
}

export async function deleteTable(actor, tableId) {
  const table = await RestaurantTable.findById(tableId);
  if (!table) {
    throw new AppError('Table not found.', 404);
  }
  assertSameTenant(actor, table.restaurantId);

  const activeOrderCount = await Order.countDocuments({
    restaurantId: table.restaurantId,
    tableId: table._id,
    orderStatus: { $in: ['pending_verification', 'accepted', 'preparing', 'ready'] },
  });

  if (activeOrderCount > 0) {
    throw new AppError(
      'Cannot delete a table while it has active or pending orders.',
      400
    );
  }

  await TableSession.updateMany(
    { restaurantId: table.restaurantId, tableId: table._id, status: 'active' },
    { $set: { status: 'closed', endedAt: new Date() } }
  );
  await table.deleteOne();
  return { deletedId: tableId };
}

export async function generateTableQr(actor, tableId) {
  const table = await RestaurantTable.findById(tableId);
  if (!table) {
    throw new AppError('Table not found.', 404);
  }
  assertSameTenant(actor, table.restaurantId);

  const restaurant = await ensureRestaurantWithSlug(table.restaurantId);
  const qrCreds = createQrCredentials();

  table.qrTokenHash = qrCreds.qrTokenHash;
  table.qrTokenEncrypted = qrCreds.qrTokenEncrypted;
  table.qrGeneratedAt = qrCreds.qrGeneratedAt;
  table.qrRevoked = false;
  await table.save();

  // Close old sessions tied to the previous QR token
  await TableSession.updateMany(
    { restaurantId: table.restaurantId, tableId: table._id, status: 'active' },
    { $set: { status: 'closed', endedAt: new Date() } }
  );

  return buildQrResponse(table, restaurant, qrCreds.rawToken);
}

export async function getTableQr(actor, tableId) {
  const table = await RestaurantTable.findById(tableId).select(
    '+qrTokenHash +qrTokenEncrypted'
  );
  if (!table) {
    throw new AppError('Table not found.', 404);
  }
  assertSameTenant(actor, table.restaurantId);

  if (table.qrRevoked || !table.qrTokenEncrypted) {
    return {
      table: table.toJSON(),
      qrRevoked: true,
      qrUrl: null,
      qrDataUrl: null,
    };
  }

  const restaurant = await ensureRestaurantWithSlug(table.restaurantId);
  const rawToken = decryptToken(table.qrTokenEncrypted);
  if (!rawToken) {
    throw new AppError('Stored QR token could not be decoded. Please regenerate QR.', 500);
  }

  return buildQrResponse(table, restaurant, rawToken);
}

export async function revokeTableQr(actor, tableId) {
  const table = await RestaurantTable.findById(tableId);
  if (!table) {
    throw new AppError('Table not found.', 404);
  }
  assertSameTenant(actor, table.restaurantId);

  table.qrTokenHash = null;
  table.qrTokenEncrypted = null;
  table.qrRevoked = true;
  await table.save();

  await TableSession.updateMany(
    { restaurantId: table.restaurantId, tableId: table._id, status: 'active' },
    { $set: { status: 'closed', endedAt: new Date() } }
  );

  return table;
}
