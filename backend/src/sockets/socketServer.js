import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { ROLES } from '../config/roles.js';
import { KitchenStation } from '../models/KitchenStation.js';
import { TableSession } from '../models/TableSession.js';
import { User } from '../models/User.js';
import { hashToken } from '../utils/cryptoTokens.js';
import { verifyAccessToken } from '../utils/jwt.js';

let ioInstance = null;

export function getIO() {
  return ioInstance;
}

export const ROOMS = {
  restaurant: (restaurantId) => `restaurant:${restaurantId}`,
  staff: (restaurantId) => `restaurant:${restaurantId}:staff`,
  managers: (restaurantId) => `restaurant:${restaurantId}:managers`,
  kdsAll: (restaurantId) => `restaurant:${restaurantId}:kds`,
  station: (restaurantId, stationId) => `restaurant:${restaurantId}:station:${stationId}`,
  customerSession: (restaurantId, sessionId) =>
    `restaurant:${restaurantId}:session:${sessionId}`,
};

/**
 * Initializes Socket.IO on the given HTTP server with strict JWT & TableSession authentication.
 */
export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((o) => o.trim()),
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  io.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth || {};
      const token =
        auth.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : '');

      if (token) {
        const decoded = verifyAccessToken(token);
        const user = await User.findById(decoded.sub).select('+tokenVersion');
        if (!user || user.status !== 'active') {
          return next(new Error('Unauthorized: user account is inactive or missing'));
        }
        if ((user.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)) {
          return next(new Error('Unauthorized: session invalidated'));
        }
        socket.data.actorType = 'staff';
        socket.data.user = user;
        return next();
      }

      const tableSessionToken =
        auth.tableSessionToken || socket.handshake.headers?.['x-table-session'] || '';
      if (tableSessionToken) {
        const session = await TableSession.findOne({
          sessionTokenHash: hashToken(tableSessionToken),
          status: 'active',
        });
        if (!session) {
          return next(new Error('Unauthorized: invalid or expired table session'));
        }
        socket.data.actorType = 'customer';
        socket.data.tableSession = session;
        return next();
      }

      return next(new Error('Authentication required for real-time connection'));
    } catch {
      return next(new Error('Invalid real-time authentication credentials'));
    }
  });

  io.on('connection', async (socket) => {
    if (socket.data.actorType === 'customer') {
      const session = socket.data.tableSession;
      const room = ROOMS.customerSession(session.restaurantId.toString(), session._id.toString());
      await socket.join(room);

      socket.on('join-room', () => {
        socket.emit('socket:error', {
          message: 'Unauthorized room subscription attempt blocked.',
        });
      });
      return;
    }

    const user = socket.data.user;
    const restaurantId = user.restaurantId ? user.restaurantId.toString() : null;
    if (!restaurantId) {
      socket.emit('socket:connected', { joinedRooms: [] });
      return;
    }

    const joinedRooms = [ROOMS.restaurant(restaurantId)];
    await socket.join(ROOMS.restaurant(restaurantId));

    if (
      [
        ROLES.SUPER_ADMIN,
        ROLES.RESTAURANT_OWNER,
        ROLES.MANAGER,
        ROLES.WAITER,
        ROLES.CASHIER,
      ].includes(user.role)
    ) {
      const staffRoom = ROOMS.staff(restaurantId);
      await socket.join(staffRoom);
      joinedRooms.push(staffRoom);
    }

    if ([ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER, ROLES.MANAGER].includes(user.role)) {
      const managersRoom = ROOMS.managers(restaurantId);
      const kdsRoom = ROOMS.kdsAll(restaurantId);
      await socket.join([managersRoom, kdsRoom]);
      joinedRooms.push(managersRoom, kdsRoom);

      const allStations = await KitchenStation.find({ restaurantId, isActive: true }).select('_id');
      for (const st of allStations) {
        const stRoom = ROOMS.station(restaurantId, st._id.toString());
        await socket.join(stRoom);
        joinedRooms.push(stRoom);
      }
      socket.data.assignedStationIds = allStations.map((s) => s._id.toString());
    } else if (user.role === ROLES.KITCHEN_STAFF) {
      const assignedStations = await KitchenStation.find({
        restaurantId,
        assignedEmployees: user._id,
        isActive: true,
      }).select('_id');

      const stationIds = [];
      for (const st of assignedStations) {
        const stRoom = ROOMS.station(restaurantId, st._id.toString());
        await socket.join(stRoom);
        joinedRooms.push(stRoom);
        stationIds.push(st._id.toString());
      }
      socket.data.assignedStationIds = stationIds;
    }

    socket.emit('socket:connected', {
      userId: user._id.toString(),
      role: user.role,
      restaurantId,
      assignedStationIds: socket.data.assignedStationIds || [],
      joinedRooms,
    });

    // Guarded station subscription request (blocks unauthorized cross-restaurant or unassigned station joins)
    socket.on('kitchen:subscribe-station', async ({ stationId } = {}) => {
      if (!stationId) return;
      const isManagerOrOwner = [
        ROLES.SUPER_ADMIN,
        ROLES.RESTAURANT_OWNER,
        ROLES.MANAGER,
      ].includes(user.role);

      if (isManagerOrOwner) {
        const station = await KitchenStation.findOne({ _id: stationId, restaurantId });
        if (!station) {
          socket.emit('socket:error', { message: 'Station not found in your restaurant.' });
          return;
        }
        await socket.join(ROOMS.station(restaurantId, stationId));
        return;
      }

      if (
        user.role === ROLES.KITCHEN_STAFF &&
        (socket.data.assignedStationIds || []).includes(String(stationId))
      ) {
        await socket.join(ROOMS.station(restaurantId, stationId));
        return;
      }

      socket.emit('socket:error', {
        message: 'Access denied: you are not assigned to this kitchen station.',
      });
    });

    socket.on('join-room', () => {
      socket.emit('socket:error', {
        message: 'Direct room joins are prohibited; rooms are assigned server-side.',
      });
    });
  });

  ioInstance = io;
  return io;
}
