import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { Invoice } from '../models/Invoice.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Refund } from '../models/Refund.js';
import { AppError } from '../utils/AppError.js';
import { round2 } from '../utils/billingCalculator.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { syncBillingSessionAfterInvoiceSettlement } from './billingSessionService.js';

function generateRefundReference() {
  return `REF-${Date.now().toString().slice(-6)}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;
}

export async function processRefund(actor, paymentId, { amount, reason }) {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    throw new AppError('Invalid payment ID.', 400);
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new AppError('Payment record not found.', 404);
  }
  assertSameTenant(actor, payment.restaurantId);

  if (!['completed', 'partially_refunded'].includes(payment.status)) {
    throw new AppError(`Cannot refund a payment with status '${payment.status}'.`, 400);
  }

  const requestedRefund = round2(amount);
  const refundableBalance = round2(payment.amount - (payment.refundedAmount || 0));

  if (requestedRefund <= 0) {
    throw new AppError('Refund amount must be greater than zero.', 400);
  }
  if (requestedRefund > refundableBalance) {
    throw new AppError(
      `Refund amount (${requestedRefund}) exceeds refundable balance (${refundableBalance}).`,
      400
    );
  }

  let gatewayRefundId = '';
  if (payment.gateway === 'razorpay') {
    if (!env.isRazorpayConfigured || !payment.gatewayPaymentId) {
      throw new AppError(
        'Razorpay credentials are not configured on the server; gateway refund cannot be processed.',
        503
      );
    }

    const authHeader = Buffer.from(
      `${env.razorpay.keyId}:${env.razorpay.keySecret}`
    ).toString('base64');

    const rpRes = await fetch(
      `https://api.razorpay.com/v1/payments/${payment.gatewayPaymentId}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(requestedRefund * 100),
          notes: { reason },
        }),
      }
    );
    const rpData = await rpRes.json();
    if (!rpRes.ok) {
      throw new AppError(
        rpData?.error?.description || 'Razorpay refund API rejected the request.',
        502
      );
    }
    gatewayRefundId = rpData.id || '';
  }

  const refundType = requestedRefund >= refundableBalance ? 'full' : 'partial';

  return runWithOptionalTransaction(async (session) => {
    const opts = session ? { session } : {};

    const freshPayment = await Payment.findById(payment._id, null, opts);
    const currentRefundable = round2(
      freshPayment.amount - (freshPayment.refundedAmount || 0)
    );
    if (requestedRefund > currentRefundable) {
      throw new AppError('Refund amount exceeds current refundable balance.', 400);
    }

    const newPaymentRefunded = round2((freshPayment.refundedAmount || 0) + requestedRefund);
    const nextPaymentStatus =
      newPaymentRefunded >= round2(freshPayment.amount - 0.009)
        ? 'refunded'
        : 'partially_refunded';

    const updatedPayment = await Payment.findOneAndUpdate(
      { _id: freshPayment._id },
      {
        $set: {
          refundedAmount: newPaymentRefunded,
          status: nextPaymentStatus,
        },
      },
      { new: true, ...opts }
    );

    const invoice = await Invoice.findById(freshPayment.invoiceId, null, opts);
    const newInvoiceRefunded = round2((invoice.refundedAmount || 0) + requestedRefund);
    const nextInvoiceStatus =
      newInvoiceRefunded >= round2(invoice.amountPaid - 0.009)
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED';

    const updatedInvoice = await Invoice.findByIdAndUpdate(
      invoice._id,
      {
        $set: {
          refundedAmount: newInvoiceRefunded,
          paymentStatus: nextInvoiceStatus,
        },
      },
      { new: true, ...opts }
    );

    await Order.findByIdAndUpdate(
      invoice.orderId,
      {
        $set: {
          refundedAmount: newInvoiceRefunded,
          paymentStatus: nextInvoiceStatus,
        },
      },
      opts
    );

    if (invoice.billingSessionId) {
      await syncBillingSessionAfterInvoiceSettlement({
        billingSessionId: invoice.billingSessionId,
        invoice: updatedInvoice,
        amountPaid: updatedInvoice.amountPaid,
        remainingBalance: updatedInvoice.remainingBalance,
        refundedAmount: newInvoiceRefunded,
        paymentStatus: nextInvoiceStatus,
        opts,
      });
    }

    const [refund] = await Refund.create(
      [
        {
          restaurantId: freshPayment.restaurantId,
          invoiceId: invoice._id,
          orderId: invoice.orderId,
          paymentId: freshPayment._id,
          refundReference: generateRefundReference(),
          amount: requestedRefund,
          reason,
          refundType,
          status: 'completed',
          gatewayRefundId,
          approvedBy: actor._id,
          refundedAt: new Date(),
        },
      ],
      opts
    );

    await BillingAuditLog.create(
      [
        {
          restaurantId: freshPayment.restaurantId,
          actorId: actor._id,
          actorRole: actor.role,
          action: 'REFUND_PROCESSED',
          orderId: invoice.orderId,
          invoiceId: invoice._id,
          paymentId: freshPayment._id,
          refundId: refund._id,
          details: {
            refundReference: refund.refundReference,
            amount: requestedRefund,
            refundType,
            reason,
          },
        },
      ],
      opts
    );

    return {
      refund,
      payment: updatedPayment,
      invoice: updatedInvoice,
    };
  });
}

export async function listRefunds(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };

  if (query.from || query.to) {
    filter.refundedAt = {};
    if (query.from) filter.refundedAt.$gte = new Date(query.from);
    if (query.to) filter.refundedAt.$lte = new Date(query.to);
  }

  return Refund.find(filter)
    .populate('approvedBy', 'fullName role')
    .populate('invoiceId', 'invoiceNumber orderNumber tableNumber')
    .populate('paymentId', 'paymentReference method amount')
    .sort({ refundedAt: -1 })
    .limit(100);
}
