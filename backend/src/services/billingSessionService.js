import crypto from 'node:crypto';
import { BillingSession } from '../models/BillingSession.js';
import { Invoice } from '../models/Invoice.js';
import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { emitBillingSessionEvent } from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { calculateBillTotals, round2 } from '../utils/billingCalculator.js';

function generateBillingSessionNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BS-${y}${m}${d}-${rand}`;
}

/**
 * Finds the active unpaid BillingSession for a table or opens a brand-new one.
 * Paid or closed sessions are never reopened or extended by new orders.
 */
export async function findOrCreateActiveBillingSession({
  restaurantId,
  table = null,
  tableSessionId = null,
}) {
  if (!table) {
    return BillingSession.create({
      restaurantId,
      tableId: null,
      tableNumber: 'Walk-In',
      tableSessionId: null,
      sessionNumber: generateBillingSessionNumber(),
      orderIds: [],
      sessionStatus: 'OPEN',
      paymentStatus: 'UNPAID',
      isActiveTableBill: false,
      openedAt: new Date(),
    });
  }

  let existing = await BillingSession.findOne({
    restaurantId,
    tableId: table._id,
    isActiveTableBill: true,
  });

  if (existing) {
    if (existing.sessionStatus === 'PAYMENT_PENDING' || existing.paidAmount > 0) {
      throw new AppError(
        'A payment is currently in progress or partially paid on this table bill. Complete or cancel the pending payment before adding more dishes.',
        409
      );
    }
    if (tableSessionId && !existing.tableSessionId) {
      existing.tableSessionId = tableSessionId;
      await existing.save();
    }
    return existing;
  }

  try {
    return await BillingSession.create({
      restaurantId,
      tableId: table._id,
      tableNumber: table.tableNumber,
      tableSessionId: tableSessionId || null,
      sessionNumber: generateBillingSessionNumber(),
      orderIds: [],
      sessionStatus: 'OPEN',
      paymentStatus: 'UNPAID',
      isActiveTableBill: true,
      openedAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      existing = await BillingSession.findOne({
        restaurantId,
        tableId: table._id,
        isActiveTableBill: true,
      });
      if (existing) {
        if (existing.sessionStatus === 'PAYMENT_PENDING' || existing.paidAmount > 0) {
          throw new AppError(
            'A payment is currently in progress on this table bill.',
            409
          );
        }
        return existing;
      }
    }
    throw err;
  }
}

/**
 * Flattens line items across all active order rounds in a BillingSession.
 */
export function buildCombinedItemsFromOrders(orders = []) {
  const activeOrders = orders.filter(
    (o) => !['rejected', 'cancelled'].includes(o.orderStatus)
  );
  const allItems = [];
  for (const ord of activeOrders) {
    for (const item of ord.items || []) {
      const plain = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
      allItems.push({
        ...plain,
        orderId: ord._id,
        orderNumber: ord.orderNumber,
        roundNumber: ord.roundNumber || 1,
        orderStatus: ord.orderStatus,
        orderedAt: ord.createdAt,
      });
    }
  }
  return allItems;
}

/**
 * Recomputes combined subtotal, discounts, GST breakdown, service charge, and grandTotal
 * across all non-rejected/non-cancelled orders in a BillingSession.
 */
export async function recalculateBillingSession(
  billingSessionId,
  restaurantDoc = null,
  { emit = true } = {}
) {
  if (!billingSessionId) return null;
  const session = await BillingSession.findById(billingSessionId);
  if (!session) return null;

  const [restaurant, orders] = await Promise.all([
    restaurantDoc || Restaurant.findById(session.restaurantId),
    Order.find({ _id: { $in: session.orderIds } }).sort({
      roundNumber: 1,
      createdAt: 1,
    }),
  ]);
  if (!restaurant) return session;

  const activeOrders = orders.filter(
    (o) => !['rejected', 'cancelled'].includes(o.orderStatus)
  );

  const combinedSubtotal = round2(
    activeOrders.reduce((sum, ord) => sum + Number(ord.subtotal || 0), 0)
  );
  const offerDiscount = round2(
    activeOrders.reduce((sum, ord) => {
      const appliedSum = (ord.appliedOffers || []).reduce(
        (s, a) => s + Number(a.discountAmount || 0),
        0
      );
      return sum + appliedSum;
    }, 0)
  );

  let manualDiscount = 0;
  if (session.manualDiscountType === 'percentage') {
    manualDiscount = round2((combinedSubtotal * Number(session.manualDiscountValue || 0)) / 100);
  } else if (session.manualDiscountType === 'fixed') {
    manualDiscount = round2(Number(session.manualDiscountValue || 0));
  }

  const totalDiscount = round2(Math.min(combinedSubtotal, offerDiscount + manualDiscount));
  const bill = calculateBillTotals({
    subtotal: combinedSubtotal,
    discount: totalDiscount,
    settings: restaurant.settings,
  });

  const remainingBalance = Math.max(0, round2(bill.grandTotal - Number(session.paidAmount || 0)));

  session.subtotal = bill.subtotal;
  session.offerDiscount = offerDiscount;
  session.discount = bill.discount;
  session.taxEnabled = bill.taxEnabled;
  session.cgstRate = bill.cgstRate;
  session.sgstRate = bill.sgstRate;
  session.cgstAmount = bill.cgstAmount;
  session.sgstAmount = bill.sgstAmount;
  session.taxRate = bill.taxRate;
  session.taxAmount = bill.taxAmount;
  session.serviceChargeRate = bill.serviceChargeRate;
  session.serviceChargeAmount = bill.serviceChargeAmount;
  session.roundingAdjustment = bill.roundingAdjustment;
  session.grandTotal = bill.grandTotal;
  session.remainingBalance = remainingBalance;
  await session.save();

  // Keep unpaid active combined Invoice synchronized if one was already generated before more dishes arrived
  if (session.invoiceId) {
    const invoice = await Invoice.findById(session.invoiceId);
    if (invoice && invoice.status === 'active' && invoice.amountPaid === 0) {
      invoice.orderIds = activeOrders.map((o) => o._id);
      invoice.orderNumbers = activeOrders.map((o) => o.orderNumber);
      invoice.orderNumber = activeOrders.map((o) => o.orderNumber).join(', ') || invoice.orderNumber;
      invoice.items = buildCombinedItemsFromOrders(activeOrders).map((item) => ({
        orderId: item.orderId,
        orderNumber: item.orderNumber,
        roundNumber: item.roundNumber,
        menuItemId: item.menuItemId,
        name: item.name,
        portionName: item.portionName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        customizations: item.customizations || [],
        spiceLevel: item.spiceLevel || '',
        specialInstructions: item.specialInstructions || '',
      }));
      invoice.subtotal = bill.subtotal;
      invoice.discount = bill.discount;
      invoice.discountReason = session.discountReason || '';
      invoice.taxEnabled = bill.taxEnabled;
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
  }

  if (emit) {
    emitBillingSessionEvent(session);
  }

  return session;
}

/**
 * Links an Order idempotently to a BillingSession, assigns roundNumber, and recalculates combined totals.
 */
export async function attachOrderToBillingSession({
  billingSession,
  order,
  restaurant = null,
}) {
  const updatedSession = await BillingSession.findByIdAndUpdate(
    billingSession._id,
    { $addToSet: { orderIds: order._id } },
    { new: true }
  );

  const index = (updatedSession.orderIds || []).findIndex(
    (id) => id.toString() === order._id.toString()
  );
  const roundNumber = index >= 0 ? index + 1 : 1;

  await Order.findByIdAndUpdate(order._id, {
    $set: {
      billingSessionId: updatedSession._id,
      roundNumber,
      ...(updatedSession.invoiceId ? { invoiceId: updatedSession.invoiceId } : {}),
    },
  });

  order.billingSessionId = updatedSession._id;
  order.roundNumber = roundNumber;

  return recalculateBillingSession(updatedSession._id, restaurant);
}

/**
 * Builds the complete combined session snapshot (session + ordered rounds + flattened item list).
 */
export async function getPopulatedBillingSession(billingSessionId) {
  if (!billingSessionId) return null;
  const session = await BillingSession.findById(billingSessionId).populate('invoiceId');
  if (!session) return null;

  const orders = await Order.find({ _id: { $in: session.orderIds } }).sort({
    roundNumber: 1,
    createdAt: 1,
  });
  const allItems = buildCombinedItemsFromOrders(orders);

  return {
    billingSession: session,
    orders,
    allItems,
  };
}

/**
 * Synchronizes BillingSession & all linked Orders whenever the session's Invoice receives payment or refund.
 */
export async function syncBillingSessionAfterInvoiceSettlement({
  billingSessionId,
  invoice,
  amountPaid,
  remainingBalance,
  refundedAmount = 0,
  paymentStatus,
  opts = {},
}) {
  if (!billingSessionId) return null;

  const session = await BillingSession.findById(billingSessionId, null, opts);
  if (!session) return null;

  const updateFields = {
    paidAmount: amountPaid,
    remainingBalance,
    refundedAmount,
    paymentStatus,
    pendingGatewayOrderId: null,
  };

  if (paymentStatus === 'PAID') {
    updateFields.sessionStatus = 'PAID';
    updateFields.isActiveTableBill = false;
    updateFields.closedAt = session.closedAt || new Date();
  } else if (paymentStatus === 'REFUNDED' || paymentStatus === 'PARTIALLY_REFUNDED') {
    updateFields.sessionStatus = session.sessionStatus === 'PAID' ? 'PAID' : 'CLOSED';
    updateFields.isActiveTableBill = false;
    updateFields.closedAt = session.closedAt || new Date();
  } else if (paymentStatus === 'PARTIALLY_PAID') {
    updateFields.sessionStatus = 'OPEN';
  }

  const updatedSession = await BillingSession.findByIdAndUpdate(
    session._id,
    { $set: updateFields },
    { new: true, ...opts }
  );

  await Order.updateMany(
    { _id: { $in: session.orderIds } },
    {
      $set: {
        invoiceId: invoice._id,
        paidAmount: amountPaid,
        refundedAmount,
        paymentStatus,
      },
    },
    opts
  );

  return updatedSession;
}
