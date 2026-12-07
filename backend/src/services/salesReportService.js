import mongoose from 'mongoose';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { Invoice } from '../models/Invoice.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Refund } from '../models/Refund.js';
import { round2 } from '../utils/billingCalculator.js';
import { resolveScopedRestaurantId } from '../utils/tenantScope.js';

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export async function getSalesReport(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const restObjectId = new mongoose.Types.ObjectId(restaurantId);

  const now = new Date();
  const fromDate = query.from
    ? startOfDay(new Date(query.from))
    : startOfDay(new Date(now.getTime() - 6 * 86400000));
  const toDate = query.to ? endOfDay(new Date(query.to)) : endOfDay(now);

  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const [
    todayPayments,
    periodPayments,
    periodRefunds,
    periodInvoices,
    allActiveOrders,
    recentAuditLogs,
  ] = await Promise.all([
    Payment.find({
      restaurantId: restObjectId,
      status: { $in: ['completed', 'partially_refunded', 'refunded'] },
      paidAt: { $gte: todayStart, $lte: todayEnd },
    }),
    Payment.find({
      restaurantId: restObjectId,
      status: { $in: ['completed', 'partially_refunded', 'refunded'] },
      paidAt: { $gte: fromDate, $lte: toDate },
    }),
    Refund.find({
      restaurantId: restObjectId,
      status: 'completed',
      refundedAt: { $gte: fromDate, $lte: toDate },
    }),
    Invoice.find({
      restaurantId: restObjectId,
      status: 'active',
      billedAt: { $gte: fromDate, $lte: toDate },
    }),
    Order.find({
      restaurantId: restObjectId,
      orderStatus: { $nin: ['rejected', 'cancelled'] },
    }).select('paymentStatus totalAmount paidAmount'),
    BillingAuditLog.find({ restaurantId: restObjectId })
      .populate('actorId', 'fullName role')
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  const todaySales = round2(todayPayments.reduce((sum, p) => sum + p.amount, 0));

  let periodSales = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let onlineTotal = 0;
  let cardTotal = 0;

  const methodStats = {
    cash: { method: 'cash', label: 'Cash', total: 0, count: 0 },
    upi: { method: 'upi', label: 'UPI', total: 0, count: 0 },
    online: { method: 'online', label: 'Online', total: 0, count: 0 },
    card: { method: 'card', label: 'Card', total: 0, count: 0 },
  };

  const dailyMap = new Map();
  const ensureDay = (dateVal) => {
    const key = new Date(dateVal).toISOString().slice(0, 10);
    if (!dailyMap.has(key)) {
      dailyMap.set(key, {
        date: key,
        sales: 0,
        cash: 0,
        upi: 0,
        online: 0,
        card: 0,
        refunds: 0,
        invoiceCount: 0,
      });
    }
    return dailyMap.get(key);
  };

  for (const p of periodPayments) {
    periodSales = round2(periodSales + p.amount);
    if (p.method === 'cash') cashTotal = round2(cashTotal + p.amount);
    if (p.method === 'upi') upiTotal = round2(upiTotal + p.amount);
    if (p.method === 'online') onlineTotal = round2(onlineTotal + p.amount);
    if (p.method === 'card') cardTotal = round2(cardTotal + p.amount);

    if (methodStats[p.method]) {
      methodStats[p.method].total = round2(methodStats[p.method].total + p.amount);
      methodStats[p.method].count += 1;
    }

    const day = ensureDay(p.paidAt || p.createdAt);
    day.sales = round2(day.sales + p.amount);
    if (day[p.method] !== undefined) {
      day[p.method] = round2(day[p.method] + p.amount);
    }
  }

  let totalRefunds = 0;
  for (const r of periodRefunds) {
    totalRefunds = round2(totalRefunds + r.amount);
    const day = ensureDay(r.refundedAt || r.createdAt);
    day.refunds = round2(day.refunds + r.amount);
  }

  for (const inv of periodInvoices) {
    const day = ensureDay(inv.billedAt || inv.createdAt);
    day.invoiceCount += 1;
  }

  let paidOrdersCount = 0;
  let unpaidOrdersCount = 0;
  let partiallyPaidOrdersCount = 0;
  let pendingPaymentsAmount = 0;

  for (const ord of allActiveOrders) {
    const st = String(ord.paymentStatus || '').toUpperCase();
    if (st === 'PAID') {
      paidOrdersCount += 1;
    } else if (st === 'PARTIALLY_PAID' || st === 'PARTIAL') {
      partiallyPaidOrdersCount += 1;
      pendingPaymentsAmount = round2(
        pendingPaymentsAmount + Math.max(0, (ord.totalAmount || 0) - (ord.paidAmount || 0))
      );
    } else if (st === 'UNPAID' || st === 'PENDING' || !st) {
      unpaidOrdersCount += 1;
      pendingPaymentsAmount = round2(pendingPaymentsAmount + (ord.totalAmount || 0));
    }
  }

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    range: {
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
    },
    kpis: {
      todaySales,
      periodSales,
      netSales: round2(periodSales - totalRefunds),
      cashTotal,
      upiTotal,
      onlineTotal,
      cardTotal,
      totalRefunds,
      pendingPaymentsAmount,
      paidOrdersCount,
      unpaidOrdersCount,
      partiallyPaidOrdersCount,
      totalInvoicesCount: periodInvoices.length,
    },
    paymentMethodBreakdown: Object.values(methodStats),
    dailyBreakdown,
    recentAuditLogs,
  };
}
