import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { BillingSession } from '../models/BillingSession.js';
import { Invoice } from '../models/Invoice.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import {
  emitBillingSessionEvent,
  emitCustomerOrderEvent,
  emitStaffEvent,
} from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { round2 } from '../utils/billingCalculator.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { syncBillingSessionAfterInvoiceSettlement } from './billingSessionService.js';

function generatePaymentReference(prefix = 'PAY') {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${Date.now().toString().slice(-6)}-${rand}`;
}

async function applyPaymentLegsToInvoice({
  actor,
  invoice,
  legs,
  idempotencyKey = null,
  gateway = 'manual',
  gatewayOrderId = null,
  gatewayPaymentId = null,
  gatewaySignature = null,
}) {
  const totalPayAmount = round2(legs.reduce((sum, leg) => sum + Number(leg.amount), 0));
  if (totalPayAmount <= 0) {
    throw new AppError('Payment amount must be greater than zero.', 400);
  }

  return runWithOptionalTransaction(async (session) => {
    const opts = session ? { session } : {};

    // Idempotency protection
    if (idempotencyKey) {
      const existingByKey = await Payment.find(
        { invoiceId: invoice._id, idempotencyKey },
        null,
        opts
      );
      if (existingByKey.length > 0) {
        const currentInvoice = await Invoice.findById(invoice._id, null, opts);
        return {
          invoice: currentInvoice,
          payments: existingByKey,
          idempotentReplay: true,
        };
      }
    }

    if (gatewayPaymentId) {
      const existingGatewayPay = await Payment.findOne(
        { gatewayPaymentId },
        null,
        opts
      );
      if (existingGatewayPay) {
        const currentInvoice = await Invoice.findById(invoice._id, null, opts);
        return {
          invoice: currentInvoice,
          payments: [existingGatewayPay],
          idempotentReplay: true,
        };
      }
    }

    // Atomic balance precondition prevents concurrent overpayment
    const freshInvoice = await Invoice.findById(invoice._id, null, opts);
    if (!freshInvoice || freshInvoice.status !== 'active') {
      throw new AppError('Invoice is unavailable for payment.', 404);
    }
    if (freshInvoice.remainingBalance <= 0 || freshInvoice.paymentStatus === 'PAID') {
      throw new AppError('Invoice is already fully paid.', 400);
    }
    if (totalPayAmount > round2(freshInvoice.remainingBalance + 0.01)) {
      throw new AppError(
        `Payment amount (${totalPayAmount}) exceeds remaining balance (${freshInvoice.remainingBalance}).`,
        400
      );
    }

    const newAmountPaid = round2(freshInvoice.amountPaid + totalPayAmount);
    const newRemaining = Math.max(0, round2(freshInvoice.grandTotal - newAmountPaid));
    const nextPaymentStatus = newRemaining <= 0.009 ? 'PAID' : 'PARTIALLY_PAID';
    const finalRemaining = nextPaymentStatus === 'PAID' ? 0 : newRemaining;

    const updatedInvoice = await Invoice.findOneAndUpdate(
      {
        _id: freshInvoice._id,
        remainingBalance: { $gte: round2(totalPayAmount - 0.01) },
      },
      {
        $set: {
          amountPaid: newAmountPaid,
          remainingBalance: finalRemaining,
          paymentStatus: nextPaymentStatus,
        },
      },
      { new: true, ...opts }
    );

    if (!updatedInvoice) {
      throw new AppError('Concurrent payment detected or insufficient remaining balance.', 409);
    }

    const splitGroupId = legs.length > 1 ? `SPL-${crypto.randomBytes(3).toString('hex').toUpperCase()}` : null;
    const docsToCreate = legs.map((leg, idx) => {
      const doc = {
        restaurantId: updatedInvoice.restaurantId,
        invoiceId: updatedInvoice._id,
        orderId: updatedInvoice.orderId,
        billingSessionId: updatedInvoice.billingSessionId || null,
        paymentReference: generatePaymentReference(),
        splitGroupId,
        method: leg.method,
        amount: round2(leg.amount),
        status: 'completed',
        upiReference: leg.upiReference || '',
        notes: leg.notes || '',
        gateway,
        gatewayOrderId,
        gatewaySignature,
        processedBy: actor._id,
        paidAt: new Date(),
      };
      if (idempotencyKey && idx === 0) {
        doc.idempotencyKey = idempotencyKey;
      }
      if (gatewayPaymentId && idx === 0) {
        doc.gatewayPaymentId = gatewayPaymentId;
      }
      return doc;
    });

    const createdPayments = await Payment.create(docsToCreate, opts);

    await Order.findByIdAndUpdate(
      updatedInvoice.orderId,
      {
        $set: {
          paidAmount: newAmountPaid,
          paymentStatus: nextPaymentStatus,
        },
      },
      opts
    );

    let updatedBillingSession = null;
    if (updatedInvoice.billingSessionId) {
      updatedBillingSession = await syncBillingSessionAfterInvoiceSettlement({
        billingSessionId: updatedInvoice.billingSessionId,
        invoice: updatedInvoice,
        amountPaid: newAmountPaid,
        remainingBalance: finalRemaining,
        refundedAmount: updatedInvoice.refundedAmount || 0,
        paymentStatus: nextPaymentStatus,
        opts,
      });
    }

    await BillingAuditLog.create(
      [
        {
          restaurantId: updatedInvoice.restaurantId,
          actorId: actor._id,
          actorRole: actor.role,
          action: gateway === 'razorpay' ? 'RAZORPAY_VERIFIED' : 'PAYMENT_RECORDED',
          orderId: updatedInvoice.orderId,
          invoiceId: updatedInvoice._id,
          paymentId: createdPayments[0]?._id || null,
          details: {
            billingSessionId: updatedInvoice.billingSessionId || null,
            totalPayAmount,
            methods: legs.map((l) => ({ method: l.method, amount: l.amount })),
            paymentStatus: nextPaymentStatus,
          },
        },
      ],
      opts
    );

    if (updatedBillingSession) {
      emitBillingSessionEvent(updatedBillingSession);
      if (nextPaymentStatus === 'PAID') {
        const primaryOrder = await Order.findById(updatedInvoice.orderId, null, opts);
        if (primaryOrder) {
          emitStaffEvent(updatedInvoice.restaurantId, 'staff:order-paid', {
            order: primaryOrder,
            billingSession: updatedBillingSession,
          });
          emitCustomerOrderEvent(primaryOrder, 'order:paid', {
            billingSession: updatedBillingSession,
          });
        }
      }
    }

    return {
      invoice: updatedInvoice,
      payments: createdPayments,
      billingSession: updatedBillingSession,
      idempotentReplay: false,
    };
  });
}

export async function recordPayment(actor, invoiceId, payload) {
  if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
    throw new AppError('Invalid invoice ID.', 400);
  }
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }
  assertSameTenant(actor, invoice.restaurantId);

  const legs = payload.payments?.length
    ? payload.payments
    : [
        {
          method: payload.method,
          amount: payload.amount,
          upiReference: payload.upiReference || '',
          notes: payload.notes || '',
        },
      ];

  // Online gateway payments cannot be marked complete without signature verification
  if (legs.some((l) => l.method === 'online')) {
    throw new AppError(
      'Online gateway payments must be processed and signature-verified through the payment gateway endpoint.',
      400
    );
  }

  return applyPaymentLegsToInvoice({
    actor,
    invoice,
    legs,
    idempotencyKey: payload.idempotencyKey || null,
    gateway: 'manual',
  });
}

export function getGatewayStatus() {
  return {
    razorpayConfigured: env.isRazorpayConfigured,
    keyId: env.isRazorpayConfigured ? env.razorpay.keyId : null,
  };
}

export async function createRazorpayOrder(actor, invoiceId, requestedAmount = null) {
  if (!env.isRazorpayConfigured) {
    throw new AppError(
      'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the backend. Use Cash, UPI, or Card, or configure Razorpay in .env.',
      503
    );
  }

  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }
  assertSameTenant(actor, invoice.restaurantId);

  if (invoice.remainingBalance <= 0) {
    throw new AppError('Invoice is already fully paid.', 400);
  }

  const payAmount = requestedAmount
    ? round2(requestedAmount)
    : round2(invoice.remainingBalance);
  if (payAmount <= 0 || payAmount > round2(invoice.remainingBalance + 0.01)) {
    throw new AppError('Invalid payment amount for Razorpay order.', 400);
  }

  const authHeader = Buffer.from(
    `${env.razorpay.keyId}:${env.razorpay.keySecret}`
  ).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(payAmount * 100),
      currency: invoice.restaurantSnapshot?.currency || 'INR',
      receipt: invoice.invoiceNumber,
      notes: {
        invoiceId: invoice._id.toString(),
        restaurantId: invoice.restaurantId.toString(),
        orderId: invoice.orderId.toString(),
      },
    }),
  });

  const rpOrder = await response.json();
  if (!response.ok) {
    throw new AppError(
      rpOrder?.error?.description || 'Failed to create Razorpay order.',
      502
    );
  }

  return {
    gatewayOrderId: rpOrder.id,
    amount: payAmount,
    amountInSubunits: rpOrder.amount,
    currency: rpOrder.currency,
    keyId: env.razorpay.keyId,
    invoiceId: invoice._id,
  };
}

export async function verifyRazorpayPayment(actor, payload) {
  if (!env.isRazorpayConfigured) {
    throw new AppError(
      'Razorpay credentials are not configured on the server.',
      503
    );
  }

  const invoice = await Invoice.findById(payload.invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }
  assertSameTenant(actor, invoice.restaurantId);

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${payload.razorpay_order_id}|${payload.razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(payload.razorpay_signature || ''), 'utf8');
  const expBuf = Buffer.from(expectedSignature, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError('Razorpay payment signature verification failed.', 400);
  }

  // Fetch authoritative payment amount from Razorpay API
  const authHeader = Buffer.from(
    `${env.razorpay.keyId}:${env.razorpay.keySecret}`
  ).toString('base64');
  const payRes = await fetch(
    `https://api.razorpay.com/v1/payments/${payload.razorpay_payment_id}`,
    {
      headers: { Authorization: `Basic ${authHeader}` },
    }
  );
  const rpPayment = await payRes.json();
  if (!payRes.ok || !['captured', 'authorized'].includes(rpPayment.status)) {
    throw new AppError('Razorpay payment could not be confirmed as captured.', 400);
  }

  const verifiedAmount = round2(Number(rpPayment.amount) / 100);

  return applyPaymentLegsToInvoice({
    actor,
    invoice,
    legs: [
      {
        method: 'online',
        amount: verifiedAmount,
        notes: `Razorpay Payment ${payload.razorpay_payment_id}`,
      },
    ],
    idempotencyKey: payload.idempotencyKey || null,
    gateway: 'razorpay',
    gatewayOrderId: payload.razorpay_order_id,
    gatewayPaymentId: payload.razorpay_payment_id,
    gatewaySignature: payload.razorpay_signature,
  });
}

export async function handleRazorpayWebhook(rawBodyString, signatureHeader) {
  if (!env.razorpay.webhookSecret) {
    throw new AppError('Razorpay webhook secret is not configured.', 503);
  }

  const expectedSig = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(rawBodyString)
    .digest('hex');

  const sigBuf = Buffer.from(String(signatureHeader || ''), 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError('Invalid Razorpay webhook signature.', 400);
  }

  const event = JSON.parse(rawBodyString);
  if (event.event !== 'payment.captured') {
    return { received: true, ignored: true };
  }

  const rpPay = event.payload?.payment?.entity;
  const invoiceId = rpPay?.notes?.invoiceId;
  if (!rpPay || !invoiceId) {
    return { received: true, ignored: true };
  }

  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    return { received: true, ignored: true };
  }

  const amount = round2(Number(rpPay.amount) / 100);
  await applyPaymentLegsToInvoice({
    actor: { _id: invoice.generatedBy, role: 'system' },
    invoice,
    legs: [
      {
        method: 'online',
        amount,
        notes: `Webhook captured ${rpPay.id}`,
      },
    ],
    gateway: 'razorpay',
    gatewayOrderId: rpPay.order_id,
    gatewayPaymentId: rpPay.id,
  });

  return { received: true, processed: true };
}

export async function listPayments(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };

  if (query.method) filter.method = query.method;
  if (query.status) filter.status = query.status;
  if (query.invoiceId && mongoose.Types.ObjectId.isValid(query.invoiceId)) {
    filter.invoiceId = query.invoiceId;
  }
  if (query.from || query.to) {
    filter.paidAt = {};
    if (query.from) filter.paidAt.$gte = new Date(query.from);
    if (query.to) filter.paidAt.$lte = new Date(query.to);
  }

  return Payment.find(filter)
    .populate('processedBy', 'fullName role')
    .populate('invoiceId', 'invoiceNumber orderNumber tableNumber')
    .sort({ paidAt: -1 })
    .limit(100);
}
