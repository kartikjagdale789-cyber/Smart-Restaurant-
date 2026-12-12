import crypto from 'node:crypto';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { BillingSession } from '../models/BillingSession.js';
import { Category } from '../models/Category.js';
import { Invoice } from '../models/Invoice.js';
import { MenuItem } from '../models/MenuItem.js';
import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { AppError } from '../utils/AppError.js';
import { calculateBillTotals, round2 } from '../utils/billingCalculator.js';
import { resolveMenuItemsFromDb } from '../utils/menuItemPricing.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import {
  attachOrderToBillingSession,
  buildCombinedItemsFromOrders,
  findOrCreateActiveBillingSession,
  recalculateBillingSession,
} from './billingSessionService.js';
import { sendOrderToKitchen } from './staffOrderService.js';
import { deductStockForOrder } from './stockDeductionService.js';

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${y}${m}${d}-${rand}`;
}

export async function getPosWorkspace(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);

  const [restaurant, tables, categories, rawItems, openOrders, openBillingSessions] =
    await Promise.all([
      Restaurant.findById(restaurantId),
      RestaurantTable.find({ restaurantId }).sort({ section: 1, tableNumber: 1 }),
      Category.find({ restaurantId, isActive: true }).sort({ displayOrder: 1, createdAt: 1 }),
      MenuItem.find({
        restaurantId,
        'availability.status': 'available',
        'availability.isAvailable': true,
      })
        .populate('categoryId', 'name isActive')
        .sort({ isFeatured: -1, name: 1 }),
      Order.find({
        restaurantId,
        orderStatus: { $nin: ['rejected', 'cancelled'] },
        paymentStatus: { $nin: ['paid', 'PAID', 'refunded', 'REFUNDED'] },
      })
        .populate('invoiceId')
        .sort({ createdAt: -1 }),
      BillingSession.find({
        restaurantId,
        sessionStatus: { $in: ['OPEN', 'PAYMENT_PENDING'] },
      })
        .populate('invoiceId')
        .sort({ openedAt: -1 }),
    ]);

  const activeCategoryIds = new Set(categories.map((c) => c._id.toString()));
  const now = new Date();
  const menuItems = rawItems
    .filter(
      (item) =>
        item.categoryId &&
        activeCategoryIds.has(item.categoryId._id.toString()) &&
        item.isCurrentlyOrderable(now)
    )
    .map((item) => item.toJSON());

  const openOrderById = new Map(openOrders.map((o) => [o._id.toString(), o]));
  const sessionByTable = new Map();
  const enrichedSessions = [];

  for (const bs of openBillingSessions) {
    const linkedOrders = (bs.orderIds || [])
      .map((id) => openOrderById.get(id.toString()))
      .filter(Boolean)
      .sort((a, b) => (a.roundNumber || 1) - (b.roundNumber || 1));

    if (linkedOrders.length === 0) continue;

    const allItems = buildCombinedItemsFromOrders(linkedOrders);
    const bsObj = {
      ...bs.toJSON(),
      orders: linkedOrders,
      allItems,
      orderNumbers: linkedOrders.map((o) => o.orderNumber),
    };
    enrichedSessions.push(bsObj);

    if (bs.tableId) {
      const tid = bs.tableId.toString();
      if (!sessionByTable.has(tid)) {
        sessionByTable.set(tid, bsObj);
      }
    }
  }

  const orderByTable = new Map();
  const walkInOrders = [];
  for (const ord of openOrders) {
    if (ord.tableId) {
      const tid = ord.tableId.toString();
      if (!orderByTable.has(tid)) {
        orderByTable.set(tid, ord);
      }
    } else {
      walkInOrders.push(ord);
    }
  }

  const enrichedTables = tables.map((t) => {
    const tid = t._id.toString();
    const activeBillingSession = sessionByTable.get(tid) || null;
    const activeOrder =
      activeBillingSession?.orders?.[activeBillingSession.orders.length - 1] ||
      orderByTable.get(tid) ||
      null;
    const billingStatus = activeBillingSession
      ? activeBillingSession.invoiceId?.paymentStatus ||
        activeBillingSession.paymentStatus ||
        'UNPAID'
      : !activeOrder
      ? 'no_order'
      : activeOrder.invoiceId?.paymentStatus || activeOrder.paymentStatus || 'UNPAID';
    return {
      ...t.toJSON(),
      activeOrder,
      activeBillingSession,
      billingStatus,
    };
  });

  return {
    restaurant,
    tables: enrichedTables,
    billingSessions: enrichedSessions,
    walkInOrders,
    openOrders,
    categories,
    menuItems,
  };
}

export async function listPosOrders(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = {
    restaurantId,
    orderStatus: { $nin: ['rejected', 'cancelled'] },
  };

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.tableId) {
    filter.tableId = query.tableId;
  }
  if (query.source) {
    filter.orderSource = query.source;
  }

  return Order.find(filter).populate('invoiceId').sort({ createdAt: -1 }).limit(100);
}

export async function createPosOrder(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  let table = null;
  if (payload.tableId) {
    table = await RestaurantTable.findOne({ _id: payload.tableId, restaurantId });
    if (!table) {
      throw new AppError('Selected table does not belong to this restaurant.', 404);
    }
  }

  const { validatedItems, subtotal } = await resolveMenuItemsFromDb(
    restaurantId,
    payload.items
  );
  if (validatedItems.length === 0) {
    throw new AppError('Order must contain at least one valid dish.', 400);
  }

  const bill = calculateBillTotals({
    subtotal,
    discount: 0,
    settings: restaurant.settings,
  });

  const billingSession = await findOrCreateActiveBillingSession({
    restaurantId,
    table,
    tableSessionId: null,
  });

  const order = await Order.create({
    restaurantId,
    tableId: table ? table._id : null,
    tableNumber: table ? table.tableNumber : 'Walk-In',
    tableSessionId: null,
    billingSessionId: billingSession._id,
    orderSource: 'pos',
    createdBy: actor._id,
    orderNumber: generateOrderNumber(),
    customerName: payload.customerName || '',
    items: validatedItems,
    subtotal: bill.subtotal,
    discount: 0,
    taxRate: bill.taxRate,
    tax: bill.taxAmount,
    serviceCharge: bill.serviceChargeAmount,
    totalAmount: bill.grandTotal,
    orderStatus: payload.sendToKitchen ? 'accepted' : 'accepted',
    staffApprovalStatus: 'accepted',
    acceptedBy: actor._id,
    acceptedAt: new Date(),
    kitchenStatus: 'not_sent',
    paymentStatus: 'UNPAID',
    specialInstructions: payload.specialInstructions || '',
  });

  try {
    await deductStockForOrder({
      restaurantId,
      order,
      actor,
      triggerEvent: 'POS_ORDER_CREATED',
    });
  } catch (err) {
    await Order.deleteOne({ _id: order._id }).catch(() => {});
    if (billingSession.orderIds.length === 0) {
      await BillingSession.deleteOne({ _id: billingSession._id }).catch(() => {});
    }
    throw err;
  }

  await attachOrderToBillingSession({ billingSession, order, restaurant });

  if (table && ['available', 'reserved'].includes(table.status)) {
    await RestaurantTable.findByIdAndUpdate(table._id, { $set: { status: 'occupied' } });
  }

  await BillingAuditLog.create({
    restaurantId,
    actorId: actor._id,
    actorRole: actor.role,
    action: 'POS_ORDER_CREATED',
    orderId: order._id,
    details: {
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      grandTotal: order.totalAmount,
    },
  });

  if (payload.sendToKitchen) {
    await sendOrderToKitchen(actor, order._id.toString());
    return Order.findById(order._id).populate('invoiceId').populate('kitchenTicketIds');
  }

  return order;
}

async function syncUnpaidInvoiceFromOrder(order, restaurant) {
  if (!order.invoiceId) return;
  const invoice = await Invoice.findById(order.invoiceId);
  if (!invoice || invoice.status !== 'active') return;
  if (invoice.amountPaid > 0) {
    throw new AppError(
      'Cannot modify order items or discount after a payment has already been recorded on its invoice.',
      400
    );
  }

  const bill = calculateBillTotals({
    subtotal: order.subtotal,
    discount: order.discount,
    settings: restaurant.settings,
  });

  invoice.items = order.items.map((item) => ({
    menuItemId: item.menuItemId,
    name: item.name,
    portionName: item.portionName,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    customizations: item.customizations,
    spiceLevel: item.spiceLevel,
    specialInstructions: item.specialInstructions,
  }));
  invoice.subtotal = bill.subtotal;
  invoice.discount = bill.discount;
  invoice.discountReason = order.discountReason || '';
  invoice.cgstRate = bill.cgstRate;
  invoice.sgstRate = bill.sgstRate;
  invoice.cgstAmount = bill.cgstAmount;
  invoice.sgstAmount = bill.sgstAmount;
  invoice.taxRate = bill.taxRate;
  invoice.taxAmount = bill.taxAmount;
  invoice.serviceChargeRate = bill.serviceChargeRate;
  invoice.serviceChargeAmount = bill.serviceChargeAmount;
  invoice.roundingAdjustment = bill.roundingAdjustment;
  invoice.grandTotal = bill.grandTotal;
  invoice.remainingBalance = bill.grandTotal;
  await invoice.save();
}

export async function updatePosOrderItems(actor, orderId, payload) {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);

  if (['rejected', 'cancelled'].includes(order.orderStatus)) {
    throw new AppError('Cannot modify a rejected or cancelled order.', 400);
  }
  if (order.paidAmount > 0 || ['PAID', 'PARTIALLY_PAID', 'paid', 'partial'].includes(order.paymentStatus)) {
    throw new AppError(
      'Cannot modify items once payment has been recorded against this order.',
      400
    );
  }

  const restaurant = await Restaurant.findById(order.restaurantId);
  const { validatedItems, subtotal } = await resolveMenuItemsFromDb(
    order.restaurantId,
    payload.items
  );

  const clampedDiscount = round2(Math.min(order.discount || 0, subtotal));
  const bill = calculateBillTotals({
    subtotal,
    discount: clampedDiscount,
    settings: restaurant.settings,
  });

  order.items = validatedItems;
  order.subtotal = bill.subtotal;
  order.discount = bill.discount;
  order.taxRate = bill.taxRate;
  order.tax = bill.taxAmount;
  order.serviceCharge = bill.serviceChargeAmount;
  order.totalAmount = bill.grandTotal;
  if (payload.specialInstructions !== undefined) {
    order.specialInstructions = payload.specialInstructions;
  }

  if (order.billingSessionId) {
    await order.save();
    await recalculateBillingSession(order.billingSessionId, restaurant);
  } else {
    await syncUnpaidInvoiceFromOrder(order, restaurant);
    await order.save();
  }

  await BillingAuditLog.create({
    restaurantId: order.restaurantId,
    actorId: actor._id,
    actorRole: actor.role,
    action: 'POS_ITEMS_UPDATED',
    orderId: order._id,
    invoiceId: order.invoiceId || null,
    details: { subtotal: order.subtotal, totalAmount: order.totalAmount },
  });

  return Order.findById(order._id).populate('invoiceId');
}

export async function applyDiscountToOrder(actor, orderId, { discountType, discountValue, reason }) {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);

  if (order.paidAmount > 0 || ['PAID', 'PARTIALLY_PAID', 'paid', 'partial'].includes(order.paymentStatus)) {
    throw new AppError(
      'Cannot change discount after a payment has already been recorded.',
      400
    );
  }

  let computedDiscount = 0;
  if (discountType === 'percentage') {
    if (discountValue > 100) {
      throw new AppError('Percentage discount cannot exceed 100%.', 400);
    }
    computedDiscount = round2((order.subtotal * discountValue) / 100);
  } else {
    if (discountValue > order.subtotal) {
      throw new AppError('Discount amount cannot exceed order subtotal.', 400);
    }
    computedDiscount = round2(discountValue);
  }

  const restaurant = await Restaurant.findById(order.restaurantId);
  const bill = calculateBillTotals({
    subtotal: order.subtotal,
    discount: computedDiscount,
    settings: restaurant.settings,
  });

  order.discount = bill.discount;
  order.discountReason = reason || '';
  order.taxRate = bill.taxRate;
  order.tax = bill.taxAmount;
  order.serviceCharge = bill.serviceChargeAmount;
  order.totalAmount = bill.grandTotal;

  if (order.billingSessionId) {
    await order.save();
    await BillingSession.findByIdAndUpdate(order.billingSessionId, {
      $set: {
        manualDiscountType: discountType,
        manualDiscountValue: Number(discountValue || 0),
        discountReason: reason || '',
      },
    });
    await recalculateBillingSession(order.billingSessionId, restaurant);
  } else {
    await syncUnpaidInvoiceFromOrder(order, restaurant);
    await order.save();
  }

  await BillingAuditLog.create({
    restaurantId: order.restaurantId,
    actorId: actor._id,
    actorRole: actor.role,
    action: 'DISCOUNT_APPLIED',
    orderId: order._id,
    invoiceId: order.invoiceId || null,
    details: {
      discountType,
      discountValue,
      appliedDiscount: order.discount,
      reason: order.discountReason,
    },
  });

  return Order.findById(order._id).populate('invoiceId');
}

export async function applyDiscountToBillingSession(
  actor,
  billingSessionId,
  { discountType, discountValue, reason }
) {
  const session = await BillingSession.findById(billingSessionId);
  if (!session) {
    throw new AppError('Billing session not found.', 404);
  }
  assertSameTenant(actor, session.restaurantId);

  if (session.paidAmount > 0 || session.sessionStatus === 'PAID') {
    throw new AppError(
      'Cannot modify discount after a payment has already been recorded.',
      400
    );
  }

  if (discountType === 'percentage' && discountValue > 100) {
    throw new AppError('Percentage discount cannot exceed 100%.', 400);
  }
  if (discountType === 'fixed' && discountValue > session.subtotal) {
    throw new AppError('Discount amount cannot exceed combined subtotal.', 400);
  }

  session.manualDiscountType = discountType;
  session.manualDiscountValue = Number(discountValue || 0);
  session.discountReason = reason || '';
  await session.save();

  const restaurant = await Restaurant.findById(session.restaurantId);
  const updated = await recalculateBillingSession(session._id, restaurant);

  await BillingAuditLog.create({
    restaurantId: session.restaurantId,
    actorId: actor._id,
    actorRole: actor.role,
    action: 'DISCOUNT_APPLIED',
    orderId: session.orderIds?.[0] || null,
    invoiceId: session.invoiceId || null,
    details: {
      billingSessionId: session._id,
      discountType,
      discountValue,
      appliedDiscount: updated.discount,
      reason: updated.discountReason,
    },
  });

  return updated;
}
