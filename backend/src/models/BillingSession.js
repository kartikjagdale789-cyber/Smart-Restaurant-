import mongoose from 'mongoose';
import { INVOICE_PAYMENT_STATUSES } from './Invoice.js';

export const BILLING_SESSION_STATUSES = ['OPEN', 'PAYMENT_PENDING', 'PAID', 'CLOSED'];

const billingSessionSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestaurantTable',
      default: null,
      index: true,
    },
    tableNumber: {
      type: String,
      default: 'Walk-In',
      trim: true,
    },
    tableSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TableSession',
      default: null,
      index: true,
    },
    sessionNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    orderIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
      default: [],
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    subtotal: { type: Number, default: 0, min: 0 },
    offerDiscount: { type: Number, default: 0, min: 0 },
    manualDiscountType: {
      type: String,
      enum: ['none', 'fixed', 'percentage'],
      default: 'none',
    },
    manualDiscountValue: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    discountReason: { type: String, default: '', trim: true, maxlength: 200 },
    taxEnabled: { type: Boolean, default: true },
    cgstRate: { type: Number, default: 0, min: 0 },
    sgstRate: { type: Number, default: 0, min: 0 },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    serviceChargeRate: { type: Number, default: 0, min: 0 },
    serviceChargeAmount: { type: Number, default: 0, min: 0 },
    roundingAdjustment: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    remainingBalance: { type: Number, default: 0, min: 0 },
    refundedAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: INVOICE_PAYMENT_STATUSES,
      default: 'UNPAID',
      index: true,
    },
    sessionStatus: {
      type: String,
      enum: BILLING_SESSION_STATUSES,
      default: 'OPEN',
      index: true,
    },
    // Boolean guard guaranteeing at most ONE open active billing session per table
    isActiveTableBill: {
      type: Boolean,
      default: false,
      index: true,
    },
    pendingGatewayOrderId: {
      type: String,
      default: null,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

billingSessionSchema.index(
  { restaurantId: 1, tableId: 1, isActiveTableBill: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isActiveTableBill: true,
      tableId: { $type: 'objectId' },
    },
  }
);
billingSessionSchema.index({ restaurantId: 1, sessionStatus: 1, openedAt: -1 });

export const BillingSession = mongoose.model('BillingSession', billingSessionSchema);
