import mongoose from 'mongoose';

const billingAuditLogSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      default: 'system',
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    refundId: { type: mongoose.Schema.Types.ObjectId, ref: 'Refund', default: null },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

billingAuditLogSchema.index({ restaurantId: 1, createdAt: -1 });

export const BillingAuditLog = mongoose.model('BillingAuditLog', billingAuditLogSchema);
