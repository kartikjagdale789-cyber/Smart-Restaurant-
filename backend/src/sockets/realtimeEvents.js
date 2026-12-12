import { ROOMS, getIO } from './socketServer.js';

function emitSafe(room, event, payload) {
  const io = getIO();
  if (!io) return;
  io.to(room).emit(event, payload);
}

export function emitCustomerOrderEvent(order, eventName, extra = {}) {
  if (!order?.restaurantId || !order?.tableSessionId) return;
  const room = ROOMS.customerSession(
    order.restaurantId._id ? order.restaurantId._id.toString() : order.restaurantId.toString(),
    order.tableSessionId.toString()
  );
  emitSafe(room, eventName, {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    tableNumber: order.tableNumber,
    orderStatus: order.orderStatus,
    staffApprovalStatus: order.staffApprovalStatus,
    kitchenStatus: order.kitchenStatus,
    rejectionReason: order.rejectionReason || '',
    updatedAt: order.updatedAt || new Date().toISOString(),
    order,
    ...extra,
  });
}

export function emitStaffEvent(restaurantId, eventName, payload) {
  if (!restaurantId) return;
  emitSafe(ROOMS.staff(restaurantId.toString()), eventName, payload);
}

export function emitKitchenStationEvent(restaurantId, stationId, eventName, payload) {
  if (!restaurantId || !stationId) return;
  const rid = restaurantId.toString();
  const sid = stationId.toString();
  // Emit to assigned station room and manager/all-KDS room (distinct rooms -> Socket.IO deduplicates per socket!)
  const io = getIO();
  if (!io) return;
  io.to(ROOMS.station(rid, sid)).to(ROOMS.kdsAll(rid)).emit(eventName, payload);
}

export function emitNotificationEvent(restaurantId, { recipientRole, stationId, notification }) {
  const io = getIO();
  if (!io || !restaurantId) return;
  const rid = restaurantId.toString();

  if (stationId) {
    io.to(ROOMS.station(rid, stationId.toString()))
      .to(ROOMS.kdsAll(rid))
      .emit('notification:new', { notification });
    return;
  }

  if (recipientRole === 'manager') {
    io.to(ROOMS.managers(rid)).emit('notification:new', { notification });
    return;
  }

  if (recipientRole === 'staff') {
    io.to(ROOMS.staff(rid)).emit('notification:new', { notification });
    return;
  }

  io.to(ROOMS.restaurant(rid)).emit('notification:new', { notification });
}

export function emitBillingSessionEvent(billingSession, eventName = 'billing:session-updated') {
  if (!billingSession?.restaurantId) return;
  const rid = billingSession.restaurantId._id
    ? billingSession.restaurantId._id.toString()
    : billingSession.restaurantId.toString();

  emitSafe(ROOMS.staff(rid), eventName, { billingSession });
  if (billingSession.tableSessionId) {
    const sid = billingSession.tableSessionId._id
      ? billingSession.tableSessionId._id.toString()
      : billingSession.tableSessionId.toString();
    emitSafe(ROOMS.customerSession(rid, sid), eventName, { billingSession });
  }
}
