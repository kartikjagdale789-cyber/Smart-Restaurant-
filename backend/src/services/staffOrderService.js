import { KitchenStation } from '../models/KitchenStation.js';
import { KitchenTicket } from '../models/KitchenTicket.js';
import { Order } from '../models/Order.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import {
  emitCustomerOrderEvent,
  emitKitchenStationEvent,
  emitStaffEvent,
} from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { ensureDefaultStations } from './kitchenStationService.js';
import { checkAndFlagDelayedTickets } from './kitchenTicketService.js';
import { createNotification } from './notificationService.js';
import { recalculateBillingSession } from './billingSessionService.js';
import { deductStockForOrder, reverseStockForOrder } from './stockDeductionService.js';

/**
 * Lists restaurant orders for staff dashboard with live overview KPIs and station ticket progress.
 */
export async function listStaffOrders(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  await checkAndFlagDelayedTickets(restaurantId);

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));

  const filter = { restaurantId };
  const statusParam = String(query.status || '').toLowerCase();

  if (statusParam === 'new' || statusParam === 'pending_verification') {
    filter.orderStatus = 'pending_verification';
  } else if (statusParam === 'accepted') {
    filter.orderStatus = { $in: ['accepted', 'sent_to_kitchen'] };
  } else if (statusParam === 'active') {
    filter.orderStatus = {
      $in: ['pending_verification', 'accepted', 'sent_to_kitchen', 'preparing', 'ready'],
    };
  } else if (statusParam === 'preparing') {
    filter.orderStatus = { $in: ['sent_to_kitchen', 'preparing'] };
  } else if (statusParam === 'ready') {
    filter.orderStatus = 'ready';
  } else if (statusParam === 'served') {
    filter.orderStatus = 'served';
  } else if (statusParam === 'history') {
    filter.orderStatus = { $in: ['served', 'rejected', 'cancelled', 'completed'] };
  } else if (statusParam) {
    filter.orderStatus = statusParam;
  }

  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { orderNumber: regex },
      { tableNumber: regex },
      { customerName: regex },
    ];
  }

  const [orders, total, allActiveSummaryOrders, activeTablesCount] = await Promise.all([
    Order.find(filter)
      .populate('acceptedBy', 'fullName role')
      .populate(
        'kitchenTicketIds',
        'stationName kitchenStationId status priority startedAt readyAt estimatedPreparationTime isDelayed'
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Order.countDocuments(filter),
    Order.find({
      restaurantId,
      orderStatus: {
        $in: ['pending_verification', 'accepted', 'sent_to_kitchen', 'preparing', 'ready'],
      },
    }).select('orderStatus staffApprovalStatus'),
    RestaurantTable.countDocuments({ restaurantId, status: 'occupied' }),
  ]);

  let newOrders = 0;
  let pendingVerification = 0;
  let preparing = 0;
  let readyToServe = 0;

  for (const ord of allActiveSummaryOrders) {
    if (ord.orderStatus === 'pending_verification') {
      newOrders += 1;
      pendingVerification += 1;
    } else if (['sent_to_kitchen', 'preparing'].includes(ord.orderStatus)) {
      preparing += 1;
    } else if (ord.orderStatus === 'ready') {
      readyToServe += 1;
    }
  }

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    summary: {
      newOrders,
      pendingVerification,
      preparing,
      readyToServe,
      activeTables: activeTablesCount,
    },
  };
}

export async function getStaffOrderById(actor, orderId) {
  const order = await Order.findById(orderId)
    .populate('acceptedBy', 'fullName role')
    .populate('kitchenTicketIds');

  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);
  return order;
}

/**
 * Staff accepts a pending QR order before forwarding it to the kitchen.
 */
export async function acceptOrder(actor, orderId, meta = {}) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  if (existing.staffApprovalStatus === 'accepted') {
    await deductStockForOrder({
      restaurantId: existing.restaurantId,
      order: existing,
      actor,
      triggerEvent: 'ORDER_CONFIRMED',
    });
    return existing.populate('acceptedBy', 'fullName role');
  }
  if (existing.orderStatus !== 'pending_verification') {
    throw new AppError(
      `Order cannot be accepted from status '${existing.orderStatus}'.`,
      400
    );
  }

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      restaurantId: existing.restaurantId,
      orderStatus: 'pending_verification',
      staffApprovalStatus: 'pending',
    },
    {
      $set: {
        orderStatus: 'accepted',
        staffApprovalStatus: 'accepted',
        acceptedBy: actor._id,
        acceptedAt: new Date(),
      },
    },
    { new: true }
  ).populate('acceptedBy', 'fullName role');

  if (!order) {
    throw new AppError('Order status changed concurrently. Please refresh.', 409);
  }

  try {
    const stockResult = await deductStockForOrder({
      restaurantId: order.restaurantId,
      order,
      actor,
      triggerEvent: 'ORDER_CONFIRMED',
    });
    meta.warnings = stockResult?.warnings || [];
    meta.consumption = stockResult?.consumption || null;
  } catch (err) {
    // Revert acceptance cleanly so order stays pending_verification without negative stock
    await Order.findByIdAndUpdate(order._id, {
      $set: {
        orderStatus: 'pending_verification',
        staffApprovalStatus: 'pending',
        acceptedBy: null,
        acceptedAt: null,
      },
    });
    throw err;
  }

  await createNotification({
    restaurantId: order.restaurantId,
    recipientRole: 'staff',
    type: 'order_accepted',
    title: `Order ${order.orderNumber} Accepted`,
    message: `Table ${order.tableNumber} order verified by ${actor.fullName}. Ready to send to kitchen.`,
    relatedOrderId: order._id,
  });

  emitStaffEvent(order.restaurantId, 'staff:order-accepted', { order });
  emitCustomerOrderEvent(order, 'order:accepted');

  return order;
}

/**
 * Staff rejects a pending customer order with a mandatory reason.
 */
export async function rejectOrder(actor, orderId, reason) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  if (existing.kitchenStatus !== 'not_sent') {
    throw new AppError('Orders already forwarded to the kitchen cannot be rejected here.', 400);
  }
  if (!['pending_verification', 'accepted'].includes(existing.orderStatus)) {
    throw new AppError(
      `Order cannot be rejected from status '${existing.orderStatus}'.`,
      400
    );
  }

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      restaurantId: existing.restaurantId,
      kitchenStatus: 'not_sent',
      orderStatus: { $in: ['pending_verification', 'accepted'] },
    },
    {
      $set: {
        orderStatus: 'rejected',
        staffApprovalStatus: 'rejected',
        rejectionReason: reason,
      },
    },
    { new: true }
  );

  if (!order) {
    throw new AppError('Order status changed concurrently. Please refresh.', 409);
  }

  if (order.billingSessionId) {
    await recalculateBillingSession(order.billingSessionId);
  }

  await createNotification({
    restaurantId: order.restaurantId,
    recipientRole: 'staff',
    type: 'order_rejected',
    title: `Order ${order.orderNumber} Rejected`,
    message: `Table ${order.tableNumber}: ${reason}`,
    relatedOrderId: order._id,
  });

  emitStaffEvent(order.restaurantId, 'staff:order-rejected', { order });
  emitCustomerOrderEvent(order, 'order:rejected');

  return order;
}

/**
 * Atomically & idempotently forwards a staff-accepted order to kitchen stations,
 * generating one KitchenTicket per relevant KitchenStation.
 */
export async function sendOrderToKitchen(actor, orderId) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  // Idempotent protection: if already forwarded, return existing order & tickets cleanly
  if (existing.kitchenStatus !== 'not_sent' && existing.kitchenTicketIds?.length > 0) {
    const existingTickets = await KitchenTicket.find({
      _id: { $in: existing.kitchenTicketIds },
    });
    const populatedOrder = await existing.populate('kitchenTicketIds');
    return {
      order: populatedOrder,
      tickets: existingTickets,
      alreadyForwarded: true,
      warnings: [],
    };
  }

  if (existing.staffApprovalStatus !== 'accepted' || existing.orderStatus !== 'accepted') {
    throw new AppError(
      'Order must be accepted by staff before sending to the kitchen.',
      400
    );
  }

  // Claim forwarding atomically so double-clicks cannot create duplicate tickets
  const claimedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      restaurantId: existing.restaurantId,
      staffApprovalStatus: 'accepted',
      kitchenStatus: 'not_sent',
    },
    {
      $set: {
        kitchenStatus: 'queued',
        orderStatus: 'sent_to_kitchen',
        sentToKitchenAt: new Date(),
      },
    },
    { new: true }
  );

  if (!claimedOrder) {
    const refetched = await Order.findById(orderId).populate('kitchenTicketIds');
    if (refetched && refetched.kitchenTicketIds?.length > 0) {
      return {
        order: refetched,
        tickets: refetched.kitchenTicketIds,
        alreadyForwarded: true,
        warnings: [],
      };
    }
    throw new AppError('Unable to forward order to kitchen right now.', 409);
  }

  await ensureDefaultStations(claimedOrder.restaurantId);
  const activeStations = await KitchenStation.find({
    restaurantId: claimedOrder.restaurantId,
    isActive: true,
  });

  if (activeStations.length === 0) {
    throw new AppError('No active kitchen stations are configured for this restaurant.', 400);
  }

  const defaultStation =
    activeStations.find((s) => s.isDefault) ||
    activeStations.find((s) => s.name.toLowerCase() === 'main kitchen') ||
    activeStations[0];

  const stationById = new Map(activeStations.map((s) => [s._id.toString(), s]));
  const stationByName = new Map(activeStations.map((s) => [s.name.toLowerCase(), s]));

  // Group items by resolved KitchenStation
  const groupedByStation = new Map();
  const warnings = [];

  for (const item of claimedOrder.items) {
    const rawRef = String(item.kitchenStationId || '').trim();
    let targetStation = stationById.get(rawRef) || stationByName.get(rawRef.toLowerCase());
    let usedFallback = false;

    if (!targetStation) {
      targetStation = defaultStation;
      usedFallback = true;
      warnings.push(
        `Item '${item.name}' had no matching active station ('${rawRef || 'none'}'); routed to default station '${defaultStation.name}'.`
      );
    }

    const stKey = targetStation._id.toString();
    if (!groupedByStation.has(stKey)) {
      groupedByStation.set(stKey, {
        station: targetStation,
        items: [],
        usedFallbackStation: false,
      });
    }

    const bucket = groupedByStation.get(stKey);
    if (usedFallback) bucket.usedFallbackStation = true;
    bucket.items.push({
      orderItemId: item._id,
      menuItemId: item.menuItemId,
      name: item.name,
      foodType: item.foodType,
      quantity: item.quantity,
      portionName: item.portionName,
      spiceLevel: item.spiceLevel,
      preparationTime: item.preparationTime || targetStation.defaultPreparationTime || 15,
      customizations: item.customizations || [],
      specialInstructions: item.specialInstructions || '',
    });
  }

  const createdTickets = [];
  for (const { station, items, usedFallbackStation } of groupedByStation.values()) {
    const maxPrepTime = Math.max(
      station.defaultPreparationTime || 15,
      ...items.map((i) => i.preparationTime || 0)
    );

    const ticket = await KitchenTicket.findOneAndUpdate(
      { orderId: claimedOrder._id, kitchenStationId: station._id },
      {
        $setOnInsert: {
          restaurantId: claimedOrder.restaurantId,
          orderId: claimedOrder._id,
          orderNumber: claimedOrder.orderNumber,
          tableId: claimedOrder.tableId,
          tableNumber: claimedOrder.tableNumber,
          kitchenStationId: station._id,
          stationName: station.name,
          items,
          specialInstructions: claimedOrder.specialInstructions || '',
          usedFallbackStation,
          status: 'NEW',
          priority: claimedOrder.priority || 'Normal',
          estimatedPreparationTime: maxPrepTime,
        },
      },
      { upsert: true, new: true }
    );
    createdTickets.push(ticket);
  }

  claimedOrder.kitchenTicketIds = createdTickets.map((t) => t._id);
  await claimedOrder.save();

  // Notify managers if fallback routing occurred
  if (warnings.length > 0) {
    await createNotification({
      restaurantId: claimedOrder.restaurantId,
      recipientRole: 'manager',
      type: 'station_fallback_warning',
      title: `Station Routing Warning (${claimedOrder.orderNumber})`,
      message: warnings[0],
      relatedOrderId: claimedOrder._id,
    });
  }

  // Emit station-scoped Socket.IO events & notifications
  for (const ticket of createdTickets) {
    await createNotification({
      restaurantId: claimedOrder.restaurantId,
      stationId: ticket.kitchenStationId,
      type: 'new_kitchen_ticket',
      title: `New Ticket: ${ticket.orderNumber} (${ticket.stationName})`,
      message: `Table ${ticket.tableNumber} · ${ticket.items.length} item(s)`,
      relatedOrderId: claimedOrder._id,
      relatedTicketId: ticket._id,
    });

    emitKitchenStationEvent(
      claimedOrder.restaurantId,
      ticket.kitchenStationId,
      'kitchen:new-ticket',
      { ticket }
    );
  }

  const populatedOrder = await Order.findById(claimedOrder._id)
    .populate('acceptedBy', 'fullName role')
    .populate('kitchenTicketIds');

  emitStaffEvent(claimedOrder.restaurantId, 'staff:order-sent-to-kitchen', {
    order: populatedOrder,
    tickets: createdTickets,
  });

  return {
    order: populatedOrder,
    tickets: createdTickets,
    alreadyForwarded: false,
    warnings,
  };
}

/**
 * Marks a READY order as SERVED without modifying separate paymentStatus.
 */
export async function markOrderServed(actor, orderId) {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, existing.restaurantId);

  if (existing.orderStatus === 'served') {
    return existing;
  }
  if (existing.orderStatus !== 'ready') {
    throw new AppError(
      'Order can only be marked served once all kitchen stations mark it ready.',
      400
    );
  }

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      restaurantId: existing.restaurantId,
      orderStatus: 'ready',
    },
    {
      $set: {
        orderStatus: 'served',
        servedAt: new Date(),
        'items.$[activeItem].prepStatus': 'served',
      },
    },
    {
      new: true,
      arrayFilters: [{ 'activeItem.prepStatus': { $ne: 'cancelled' } }],
    }
  ).populate('kitchenTicketIds');

  if (!order) {
    throw new AppError('Order status changed concurrently.', 409);
  }

  await createNotification({
    restaurantId: order.restaurantId,
    recipientRole: 'staff',
    type: 'order_served',
    title: `Order ${order.orderNumber} Served`,
    message: `Table ${order.tableNumber} order marked as served by ${actor.fullName}.`,
    relatedOrderId: order._id,
  });

  emitStaffEvent(order.restaurantId, 'staff:order-served', { order });
  emitCustomerOrderEvent(order, 'order:served');

  return order;
}

/**
 * Updates priority across an order and all its active kitchen tickets (Manager/Owner only).
 */
export async function updateOrderPriority(actor, orderId, priority) {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);

  order.priority = priority;
  await order.save();

  const tickets = await KitchenTicket.find({
    orderId: order._id,
    status: { $in: ['NEW', 'ACCEPTED', 'PREPARING'] },
  });

  for (const ticket of tickets) {
    ticket.priority = priority;
    await ticket.save();

    await createNotification({
      restaurantId: order.restaurantId,
      stationId: ticket.kitchenStationId,
      type: 'priority_updated',
      title: `Priority ${priority}: ${ticket.orderNumber}`,
      message: `${ticket.stationName} ticket priority updated to ${priority}.`,
      relatedOrderId: order._id,
      relatedTicketId: ticket._id,
    });

    emitKitchenStationEvent(
      order.restaurantId,
      ticket.kitchenStationId,
      'kitchen:ticket-priority',
      { ticket }
    );
  }

  return order.populate('kitchenTicketIds');
}

/**
 * Cancels an accepted/preparing order, cancels active kitchen tickets,
 * and idempotently reverses any automatic ingredient stock deductions.
 */
export async function cancelOrder(actor, orderId, reason = 'Cancelled by staff') {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);

  if (order.orderStatus === 'cancelled') {
    return { order, stockReversal: null };
  }
  if (['served', 'completed', 'rejected'].includes(order.orderStatus)) {
    throw new AppError(`Order cannot be cancelled from status '${order.orderStatus}'.`, 400);
  }

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      restaurantId: order.restaurantId,
      orderStatus: { $in: ['pending_verification', 'accepted', 'sent_to_kitchen', 'preparing', 'ready'] },
    },
    {
      $set: {
        orderStatus: 'cancelled',
        kitchenStatus: 'cancelled',
        rejectionReason: reason || 'Cancelled by staff',
      },
    },
    { new: true }
  );

  if (!updatedOrder) {
    throw new AppError('Order status changed concurrently. Please refresh.', 409);
  }

  const activeTickets = await KitchenTicket.find({
    orderId: updatedOrder._id,
    status: { $in: ['NEW', 'ACCEPTED', 'PREPARING', 'READY'] },
  });

  for (const ticket of activeTickets) {
    if (ticket.status !== 'CANCELLED') {
      ticket.status = 'CANCELLED';
      ticket.cancelledAt = new Date();
      await ticket.save();
      emitKitchenStationEvent(
        updatedOrder.restaurantId,
        ticket.kitchenStationId,
        'kitchen:ticket-cancelled',
        { ticket }
      );
    }
  }

  const stockReversal = await reverseStockForOrder({
    restaurantId: updatedOrder.restaurantId,
    order: updatedOrder,
    actor,
    reason: reason || 'Cancelled by staff',
  });

  if (updatedOrder.billingSessionId) {
    await recalculateBillingSession(updatedOrder.billingSessionId);
  }

  await createNotification({
    restaurantId: updatedOrder.restaurantId,
    recipientRole: 'staff',
    type: 'order_cancelled',
    title: `Order ${updatedOrder.orderNumber} Cancelled`,
    message: `Table ${updatedOrder.tableNumber} cancelled (${reason}).${
      stockReversal ? ' Deducted stock reversed.' : ''
    }`,
    relatedOrderId: updatedOrder._id,
  });

  emitStaffEvent(updatedOrder.restaurantId, 'staff:order-rejected', { order: updatedOrder });
  emitCustomerOrderEvent(updatedOrder, 'order:rejected');

  return { order: updatedOrder, stockReversal };
}
