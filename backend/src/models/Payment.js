import mongoose from 'mongoose';

export const PAYMENT_METHODS = ['cash', 'upi', 'online', 'card'];
export const PAYMENT_RECORD_STATUSES = [
  'pending',
  'completed',
  'failed',
  'refunded',
  'partially_refunded',
];

const paymentSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    billingSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BillingSession',
      default: null,
      index: true,
    },
    paymentReference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
    },
    splitGroupId: {
      type: String,
      default: null,
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Payment amount must be greater than zero'],
    },
    refundedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: PAYMENT_RECORD_STATUSES,
      default: 'completed',
      index: true,
    },
    upiReference: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    gateway: {
      type: String,
      enum: ['manual', 'razorpay'],
      default: 'manual',
    },
    gatewayOrderId: {
      type: String,
      default: null,
      index: true,
    },
    gatewayPaymentId: {
      type: String,
    },
    gatewaySignature: {
      type: String,
      default: null,
      select: false,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.gatewaySignature;
        delete ret.__v;
        return ret;
      },
    },
  }
);

paymentSchema.index(
  { invoiceId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
paymentSchema.index(
  { gatewayPaymentId: 1 },
  { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: 'string' } } }
);
paymentSchema.index({ restaurantId: 1, paidAt: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
