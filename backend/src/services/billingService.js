import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { BillingSession } from '../models/BillingSession.js';
import { Invoice } from '../models/Invoice.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Refund } from '../models/Refund.js';
import { Restaurant } from '../models/Restaurant.js';
import { AppError } from '../utils/AppError.js';
import { calculateBillTotals } from '../utils/billingCalculator.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import {
  buildCombinedItemsFromOrders,
  recalculateBillingSession,
} from './billingSessionService.js';

function generateInvoiceNumber(prefix = 'INV') {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix || 'INV'}-${y}${m}${d}-${rand}`;
}

/**
 * Generates or synchronizes a single GST-compliant Invoice for a combined BillingSession.
 * Idempotent: returns existing active invoice once created (and keeps unpaid items synced).
 */
export async function generateInvoiceForBillingSession(actor, billingSessionId) {
  if (!mongoose.Types.ObjectId.isValid(billingSessionId)) {
    throw new AppError('Invalid billing session ID.', 400);
  }

  let billingSession = await BillingSession.findById(billingSessionId);
  if (!billingSession) {
    throw new AppError('Billing session not found.', 404);
  }
  assertSameTenant(actor, billingSession.restaurantId);

  const restaurant = await Restaurant.findById(billingSession.restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  billingSession = await recalculateBillingSession(billingSession._id, restaurant, {
    emit: false,
  });

  const allOrders = await Order.find({
    _id: { $in: billingSession.orderIds },
  }).sort({ roundNumber: 1, createdAt: 1 });

  const activeOrders = allOrders.filter(
    (o) => !['rejected', 'cancelled'].includes(o.orderStatus)
  );
  if (activeOrders.length === 0) {
    throw new AppError('No active orders found to bill in this session.', 400);
  }

  const existingInvoice = await Invoice.findOne({
    billingSessionId: billingSession._id,
    status: 'active',
  });
  if (existingInvoice) {
    return existingInvoice;
  }

  const primaryOrder = activeOrders[0];
  const combinedItems = buildCombinedItemsFromOrders(activeOrders);
  const bill = calculateBillTotals({
    subtotal: billingSession.subtotal,
    discount: billingSession.discount || 0,
    settings: restaurant.settings,
  });
  const prefix = restaurant.settings?.invoicePrefix || 'INV';

  return runWithOptionalTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existingInTx = await Invoice.findOne(
      { billingSessionId: billingSession._id, status: 'active' },
      null,
      opts
    );
    if (existingInTx) return existingInTx;

    const [createdInvoice] = await Invoice.create(
      [
        {
          restaurantId: restaurant._id,
          orderId: primaryOrder._id,
          billingSessionId: billingSession._id,
          orderIds: activeOrders.map((o) => o._id),
          orderNumbers: activeOrders.map((o) => o.orderNumber),
          orderNumber: activeOrders.map((o) => o.orderNumber).join(', '),
          invoiceNumber: generateInvoiceNumber(prefix),
          tableId: billingSession.tableId || null,
          tableNumber: billingSession.tableNumber || 'Walk-In',
          orderSource: primaryOrder.orderSource || 'qr',
          customerName:
            activeOrders.find((o) => o.customerName)?.customerName || '',
          restaurantSnapshot: {
            name: restaurant.name,
            logo: restaurant.logo || '',
            email: restaurant.email || '',
            phone: restaurant.phone || '',
            address: restaurant.address || '',
            city: restaurant.city || '',
            state: restaurant.state || '',
            country: restaurant.country || '',
            gstNumber: restaurant.gstNumber || '',
            currency: restaurant.currency || 'INR',
          },
          items: combinedItems.map((item) => ({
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
          })),
          subtotal: bill.subtotal,
          discount: bill.discount,
          discountReason: billingSession.discountReason || '',
          taxEnabled: bill.taxEnabled,
          cgstRate: bill.cgstRate,
          sgstRate: bill.sgstRate,
          cgstAmount: bill.cgstAmount,
          sgstAmount: bill.sgstAmount,
          taxRate: bill.taxRate,
          taxAmount: bill.taxAmount,
          serviceChargeRate: bill.serviceChargeRate,
          serviceChargeAmount: bill.serviceChargeAmount,
          roundingAdjustment: bill.roundingAdjustment,
          grandTotal: bill.grandTotal,
          amountPaid: 0,
          remainingBalance: bill.grandTotal,
          refundedAmount: 0,
          paymentStatus: 'UNPAID',
          generatedBy: actor._id,
          billedAt: new Date(),
        },
      ],
      opts
    );

    await BillingSession.findByIdAndUpdate(
      billingSession._id,
      {
        $set: {
          invoiceId: createdInvoice._id,
          paymentStatus: 'UNPAID',
          remainingBalance: bill.grandTotal,
        },
      },
      opts
    );

    await Order.updateMany(
      { _id: { $in: activeOrders.map((o) => o._id) } },
      {
        $set: {
          invoiceId: createdInvoice._id,
          paymentStatus: 'UNPAID',
        },
      },
      opts
    );

    await BillingAuditLog.create(
      [
        {
          restaurantId: restaurant._id,
          actorId: actor._id,
          actorRole: actor.role,
          action: 'INVOICE_GENERATED',
          orderId: primaryOrder._id,
          invoiceId: createdInvoice._id,
          details: {
            billingSessionId: billingSession._id,
            sessionNumber: billingSession.sessionNumber,
            invoiceNumber: createdInvoice.invoiceNumber,
            orderCount: activeOrders.length,
            grandTotal: createdInvoice.grandTotal,
          },
        },
      ],
      opts
    );

    return createdInvoice;
  });
}

/**
 * Generates an immutable GST-compliant Invoice snapshot from an Order
 * (automatically resolving to the combined BillingSession invoice if linked).
 */
export async function generateInvoiceForOrder(actor, orderId) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  assertSameTenant(actor, order.restaurantId);

  if (['rejected', 'cancelled'].includes(order.orderStatus)) {
    throw new AppError('Cannot generate a bill for a rejected or cancelled order.', 400);
  }

  if (order.billingSessionId) {
    return generateInvoiceForBillingSession(actor, order.billingSessionId);
  }

  const existingInvoice = await Invoice.findOne({
    orderId: order._id,
    status: 'active',
  });
  if (existingInvoice) {
    return existingInvoice;
  }

  const restaurant = await Restaurant.findById(order.restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  const bill = calculateBillTotals({
    subtotal: order.subtotal,
    discount: order.discount || 0,
    settings: restaurant.settings,
  });

  const prefix = restaurant.settings?.invoicePrefix || 'INV';

  return runWithOptionalTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existingInTx = await Invoice.findOne(
      { orderId: order._id, status: 'active' },
      null,
      opts
    );
    if (existingInTx) return existingInTx;

    const [createdInvoice] = await Invoice.create(
      [
        {
          restaurantId: restaurant._id,
          orderId: order._id,
          orderNumber: order.orderNumber,
          invoiceNumber: generateInvoiceNumber(prefix),
          tableId: order.tableId || null,
          tableNumber: order.tableNumber || 'Walk-In',
          orderSource: order.orderSource || 'qr',
          customerName: order.customerName || '',
          restaurantSnapshot: {
            name: restaurant.name,
            logo: restaurant.logo || '',
            email: restaurant.email || '',
            phone: restaurant.phone || '',
            address: restaurant.address || '',
            city: restaurant.city || '',
            state: restaurant.state || '',
            country: restaurant.country || '',
            gstNumber: restaurant.gstNumber || '',
            currency: restaurant.currency || 'INR',
          },
          items: order.items.map((item) => ({
            menuItemId: item.menuItemId,
            name: item.name,
            portionName: item.portionName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            customizations: item.customizations || [],
            spiceLevel: item.spiceLevel || '',
            specialInstructions: item.specialInstructions || '',
          })),
          subtotal: bill.subtotal,
          discount: bill.discount,
          discountReason: order.discountReason || '',
          taxEnabled: bill.taxEnabled,
          cgstRate: bill.cgstRate,
          sgstRate: bill.sgstRate,
          cgstAmount: bill.cgstAmount,
          sgstAmount: bill.sgstAmount,
          taxRate: bill.taxRate,
          taxAmount: bill.taxAmount,
          serviceChargeRate: bill.serviceChargeRate,
          serviceChargeAmount: bill.serviceChargeAmount,
          roundingAdjustment: bill.roundingAdjustment,
          grandTotal: bill.grandTotal,
          amountPaid: 0,
          remainingBalance: bill.grandTotal,
          refundedAmount: 0,
          paymentStatus: 'UNPAID',
          generatedBy: actor._id,
          billedAt: new Date(),
        },
      ],
      opts
    );

    await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          invoiceId: createdInvoice._id,
          taxRate: bill.taxRate,
          tax: bill.taxAmount,
          serviceCharge: bill.serviceChargeAmount,
          totalAmount: bill.grandTotal,
          paymentStatus: 'UNPAID',
        },
      },
      opts
    );

    await BillingAuditLog.create(
      [
        {
          restaurantId: restaurant._id,
          actorId: actor._id,
          actorRole: actor.role,
          action: 'INVOICE_GENERATED',
          orderId: order._id,
          invoiceId: createdInvoice._id,
          details: {
            invoiceNumber: createdInvoice.invoiceNumber,
            grandTotal: createdInvoice.grandTotal,
          },
        },
      ],
      opts
    );

    return createdInvoice;
  });
}

export async function listInvoices(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));

  const filter = { restaurantId, status: 'active' };
  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { invoiceNumber: regex },
      { orderNumber: regex },
      { tableNumber: regex },
      { customerName: regex },
    ];
  }
  if (query.from || query.to) {
    filter.billedAt = {};
    if (query.from) filter.billedAt.$gte = new Date(query.from);
    if (query.to) filter.billedAt.$lte = new Date(query.to);
  }

  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .populate('generatedBy', 'fullName role')
      .sort({ billedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Invoice.countDocuments(filter),
  ]);

  return {
    invoices,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getInvoiceById(actor, invoiceId) {
  if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
    throw new AppError('Invalid invoice ID.', 400);
  }
  const invoice = await Invoice.findById(invoiceId).populate('generatedBy', 'fullName role');
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }
  assertSameTenant(actor, invoice.restaurantId);

  const [payments, refunds] = await Promise.all([
    Payment.find({ invoiceId: invoice._id })
      .populate('processedBy', 'fullName role')
      .sort({ paidAt: -1 }),
    Refund.find({ invoiceId: invoice._id })
      .populate('approvedBy', 'fullName role')
      .sort({ refundedAt: -1 }),
  ]);

  return {
    invoice,
    payments,
    refunds,
  };
}
