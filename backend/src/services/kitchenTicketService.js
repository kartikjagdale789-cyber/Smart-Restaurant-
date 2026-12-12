import { ROLES } from '../config/roles.js';
import { KitchenStation } from '../models/KitchenStation.js';
import { KitchenTicket } from '../models/KitchenTicket.js';
import { Order } from '../models/Order.js';
import {
  emitCustomerOrderEvent,
  emitKitchenStationEvent,
  emitStaffEvent,
} from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { recalculateBillingSession } from './billingSessionService.js';
import { createNotification } from './notificationService.js';
import { reverseStockForOrder } from './stockDeductionService.js';

/**
 * Server-side delay detection using authoritative `startedAt` and `estimatedPreparationTime`.
 * Atomically marks overdue PREPARING tickets as delayed once and notifies staff/managers.
 */
export async function checkAndFlagDelayedTickets(restaurantId = null) {
  const query = {
    status: 'PREPARING',
    isDelayed: false,
    startedAt: { $ne: null },
  };
  if (restaurantId) {
    query.restaurantId = restaurantId;
  }

  const preparingTickets = await KitchenTicket.find(query);
  const now = Date.now();
  const newlyDelayed = [];

  for (const ticket of preparingTickets) {
    const deadlineMs =
      new Date(ticket.startedAt).getTime() +
      (ticket.estimatedPreparationTime || 15) * 60 * 1000;
    if (now > deadlineMs) {
      const flagged = await KitchenTicket.findOneAndUpdate(
        { _id: ticket._id, status: 'PREPARING', isDelayed: false },
        { $set: { isDelayed: true, delayNotifiedAt: new Date() } },
        { new: true }
      );
      if (flagged) {
        newlyDelayed.push(flagged);
        await createNotification({
          restaurantId: flagged.restaurantId,
          recipientRole: 'staff',
          type: 'delayed_preparation',
          title: `Delayed Ticket: ${flagged.orderNumber} (${flagged.stationName})`,
          message: `Table ${flagged.tableNumber} exceeded ${flagged.estimatedPreparationTime} min prep time.`,
          relatedOrderId: flagged.orderId,
          relatedTicketId: flagged._id,
        });
        emitStaffEvent(flagged.restaurantId, 'staff:order-delayed', { ticket: flagged });
        emitKitchenStationEvent(
          flagged.restaurantId,
          flagged.kitchenStationId,
          'kitchen:ticket-delayed',
          { ticket: flagged }
        );
      }
    }
  }

  return newlyDelayed;
}

/**
 * Verifies that kitchen_staff users can only view/modify tickets for stations they are assigned to.
 */
async function assertTicketAccess(actor, ticket) {
  assertSameTenant(actor, ticket.restaurantId);

  if (actor.role === ROLES.KITCHEN_STAFF) {
    const assigned = await KitchenStation.exists({
      _id: ticket.kitchenStationId,
      restaurantId: ticket.restaurantId,
      assignedEmployees: actor._id,
    });
    if (!assigned) {
      throw new AppError(
        'Access denied: you are not assigned to this kitchen station.',
        403
      );
    }
  }
}

/**
 * Synchronizes parent Order status and item prepStatuses from all station KitchenTickets.
 */
export async function syncOrderStatusFromTickets(orderId) {
  const [order, tickets] = await Promise.all([
    Order.findById(orderId),
    KitchenTicket.find({ orderId }),
  ]);

  if (!order || tickets.length === 0) return order;

  const previousOrderStatus = order.orderStatus;

  // Map orderItemId -> station ticket status
  const ticketStatusByOrderItem = new Map();
  for (const ticket of tickets) {
    const mappedPrep =
      ticket.status === 'NEW'
        ? 'queued'
        : ticket.status === 'ACCEPTED'
        ? 'accepted'
        : ticket.status === 'PREPARING'
        ? 'preparing'
        : ticket.status === 'READY'
        ? 'ready'
        : 'cancelled';

    for (const ti of ticket.items) {
      ticketStatusByOrderItem.set(ti.orderItemId.toString(), mappedPrep);
    }
  }

  for (const orderItem of order.items) {
    const synced = ticketStatusByOrderItem.get(orderItem._id.toString());
    if (synced) {
      orderItem.prepStatus = synced;
    }
  }

  const activeTickets = tickets.filter((t) => t.status !== 'CANCELLED');

  if (activeTickets.length === 0) {
    order.orderStatus = 'cancelled';
    order.kitchenStatus = 'cancelled';
  } else if (activeTickets.every((t) => t.status === 'READY')) {
    order.orderStatus = 'ready';
    order.kitchenStatus = 'ready';
    if (!order.readyAt) order.readyAt = new Date();
  } else if (
    activeTickets.some((t) => t.status === 'PREPARING' || t.status === 'READY')
  ) {
    order.orderStatus = 'preparing';
    order.kitchenStatus = 'preparing';
  } else if (activeTickets.some((t) => t.status === 'ACCEPTED')) {
    order.orderStatus = 'sent_to_kitchen';
    order.kitchenStatus = 'queued';
  }

  await order.save();
  const populatedOrder = await Order.findById(order._id)
    .populate('acceptedBy', 'fullName role')
    .populate('kitchenTicketIds');

  // Fire transition events only when parent order status changes
  if (previousOrderStatus !== order.orderStatus) {
    if (order.orderStatus === 'preparing') {
      emitCustomerOrderEvent(populatedOrder, 'order:preparing');
      emitStaffEvent(order.restaurantId, 'staff:order-preparing', {
        order: populatedOrder,
      });
    } else if (order.orderStatus === 'ready') {
      await createNotification({
        restaurantId: order.restaurantId,
        recipientRole: 'staff',
        type: 'order_ready',
        title: `Order ${order.orderNumber} Ready to Serve!`,
        message: `All kitchen stations completed Table ${order.tableNumber} order.`,
        relatedOrderId: order._id,
      });

      emitStaffEvent(order.restaurantId, 'staff:order-ready', {
        order: populatedOrder,
      });
      emitCustomerOrderEvent(populatedOrder, 'order:ready');
    } else if (order.orderStatus === 'cancelled') {
      await reverseStockForOrder({
        restaurantId: order.restaurantId,
        order,
        reason: 'All kitchen tickets cancelled',
      });
      if (order.billingSessionId) {
        await recalculateBillingSession(order.billingSessionId);
      }
      emitStaffEvent(order.restaurantId, 'staff:order-rejected', {
        order: populatedOrder,
      });
      emitCustomerOrderEvent(populatedOrder, 'order:rejected');
    }
  }

  return populatedOrder;
}

export async function listKitchenTickets(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  await checkAndFlagDelayedTickets(restaurantId);

  const filter = { restaurantId };

  if (actor.role === ROLES.KITCHEN_STAFF) {
    const assigned = await KitchenStation.find({
      restaurantId,
      assignedEmployees: actor._id,
      isActive: true,
    }).select('_id');
    const assignedIds = assigned.map((s) => s._id);

    if (query.stationId) {
      if (!assignedIds.some((id) => id.toString() === String(query.stationId))) {
        throw new AppError(
          'Access denied: you are not assigned to the requested kitchen station.',
          403
        );
      }
      filter.kitchenStationId = query.stationId;
    } else {
      filter.kitchenStationId = { $in: assignedIds };
    }
  } else if (query.stationId) {
    filter.kitchenStationId = query.stationId;
  }

  const statusParam = String(query.status || '').toUpperCase();
  if (statusParam === 'ACTIVE') {
    filter.status = { $in: ['NEW', 'ACCEPTED', 'PREPARING'] };
  } else if (statusParam === 'DELAYED') {
    filter.status = 'PREPARING';
    filter.isDelayed = true;
  } else if (statusParam && statusParam !== 'ALL') {
    filter.status = statusParam;
  }

  const tickets = await KitchenTicket.find(filter)
    .populate('acceptedBy', 'fullName role')
    .sort({ priority: -1, createdAt: 1 });

  // Custom sort priority: Urgent > High > Normal, then oldest first
  const priorityWeight = { Urgent: 3, High: 2, Normal: 1 };
  tickets.sort((a, b) => {
    const pDiff = (priorityWeight[b.priority] || 1) - (priorityWeight[a.priority] || 1);
    if (pDiff !== 0) return pDiff;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  return tickets;
}

export async function getKitchenTicketById(actor, ticketId) {
  const ticket = await KitchenTicket.findById(ticketId).populate(
    'acceptedBy',
    'fullName role'
  );
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  await assertTicketAccess(actor, ticket);
  return ticket;
}

export async function acceptKitchenTicket(actor, ticketId) {
  const ticket = await KitchenTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  await assertTicketAccess(actor, ticket);

  if (ticket.status === 'ACCEPTED') return ticket;
  if (ticket.status !== 'NEW') {
    throw new AppError(`Ticket cannot be accepted from status '${ticket.status}'.`, 400);
  }

  const updated = await KitchenTicket.findOneAndUpdate(
    { _id: ticketId, status: 'NEW' },
    {
      $set: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
        acceptedBy: actor._id,
      },
    },
    { new: true }
  ).populate('acceptedBy', 'fullName role');

  if (!updated) {
    throw new AppError('Ticket status changed concurrently.', 409);
  }

  emitKitchenStationEvent(
    updated.restaurantId,
    updated.kitchenStationId,
    'kitchen:ticket-accepted',
    { ticket: updated }
  );

  await syncOrderStatusFromTickets(updated.orderId);
  return updated;
}

export async function startKitchenTicket(actor, ticketId) {
  const ticket = await KitchenTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  await assertTicketAccess(actor, ticket);

  if (ticket.status === 'PREPARING') return ticket;
  if (!['NEW', 'ACCEPTED'].includes(ticket.status)) {
    throw new AppError(`Ticket cannot start preparation from status '${ticket.status}'.`, 400);
  }

  const now = new Date();
  const updated = await KitchenTicket.findOneAndUpdate(
    { _id: ticketId, status: { $in: ['NEW', 'ACCEPTED'] } },
    {
      $set: {
        status: 'PREPARING',
        acceptedAt: ticket.acceptedAt || now,
        acceptedBy: ticket.acceptedBy || actor._id,
        startedAt: now,
      },
    },
    { new: true }
  ).populate('acceptedBy', 'fullName role');

  if (!updated) {
    throw new AppError('Ticket status changed concurrently.', 409);
  }

  emitKitchenStationEvent(
    updated.restaurantId,
    updated.kitchenStationId,
    'kitchen:ticket-started',
    { ticket: updated }
  );

  await syncOrderStatusFromTickets(updated.orderId);
  return updated;
}

export async function markKitchenTicketReady(actor, ticketId) {
  const ticket = await KitchenTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  await assertTicketAccess(actor, ticket);

  if (ticket.status === 'READY') {
    const order = await Order.findById(ticket.orderId).populate('kitchenTicketIds');
    return { ticket, order };
  }
  if (!['ACCEPTED', 'PREPARING'].includes(ticket.status)) {
    throw new AppError(`Ticket must be accepted or preparing before marking ready.`, 400);
  }

  const now = new Date();
  const updated = await KitchenTicket.findOneAndUpdate(
    { _id: ticketId, status: { $in: ['ACCEPTED', 'PREPARING'] } },
    {
      $set: {
        status: 'READY',
        startedAt: ticket.startedAt || now,
        readyAt: now,
      },
    },
    { new: true }
  ).populate('acceptedBy', 'fullName role');

  if (!updated) {
    throw new AppError('Ticket status changed concurrently.', 409);
  }

  emitKitchenStationEvent(
    updated.restaurantId,
    updated.kitchenStationId,
    'kitchen:ticket-ready',
    { ticket: updated }
  );

  const syncedOrder = await syncOrderStatusFromTickets(updated.orderId);
  return { ticket: updated, order: syncedOrder };
}

export async function cancelKitchenTicket(actor, ticketId) {
  const ticket = await KitchenTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  assertSameTenant(actor, ticket.restaurantId);

  if (ticket.status === 'CANCELLED') return ticket;
  if (ticket.status === 'READY') {
    throw new AppError('Completed READY tickets cannot be cancelled.', 400);
  }

  const updated = await KitchenTicket.findOneAndUpdate(
    { _id: ticketId, status: { $in: ['NEW', 'ACCEPTED', 'PREPARING'] } },
    {
      $set: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Ticket cannot be cancelled in its current state.', 409);
  }

  await createNotification({
    restaurantId: updated.restaurantId,
    stationId: updated.kitchenStationId,
    type: 'ticket_cancelled',
    title: `Ticket Cancelled: ${updated.orderNumber}`,
    message: `${updated.stationName} ticket for Table ${updated.tableNumber} was cancelled.`,
    relatedOrderId: updated.orderId,
    relatedTicketId: updated._id,
  });

  emitKitchenStationEvent(
    updated.restaurantId,
    updated.kitchenStationId,
    'kitchen:ticket-cancelled',
    { ticket: updated }
  );

  const syncedOrder = await syncOrderStatusFromTickets(updated.orderId);
  return { ticket: updated, order: syncedOrder };
}

export async function updateKitchenTicketPriority(actor, ticketId, priority) {
  const ticket = await KitchenTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Kitchen ticket not found.', 404);
  }
  assertSameTenant(actor, ticket.restaurantId);

  if (['READY', 'CANCELLED'].includes(ticket.status)) {
    throw new AppError('Cannot change priority of a completed or cancelled ticket.', 400);
  }

  ticket.priority = priority;
  await ticket.save();

  await createNotification({
    restaurantId: ticket.restaurantId,
    stationId: ticket.kitchenStationId,
    type: 'priority_updated',
    title: `Priority ${priority}: ${ticket.orderNumber}`,
    message: `${ticket.stationName} ticket priority updated to ${priority}.`,
    relatedOrderId: ticket.orderId,
    relatedTicketId: ticket._id,
  });

  emitKitchenStationEvent(
    ticket.restaurantId,
    ticket.kitchenStationId,
    'kitchen:ticket-priority',
    { ticket }
  );

  return ticket;
}
