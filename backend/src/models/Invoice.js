import mongoose from 'mongoose';

export const INVOICE_PAYMENT_STATUSES = [
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
];

const invoiceItemSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    orderNumber: { type: String, default: '' },
    roundNumber: { type: Number, default: 1 },
    menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true, trim: true },
    portionName: { type: String, default: 'Regular' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    customizations: { type: Array, default: [] },
    spiceLevel: { type: String, default: '' },
    specialInstructions: { type: String, default: '' },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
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
    orderIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
      default: [],
    },
    orderNumbers: {
      type: [String],
      default: [],
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestaurantTable',
      default: null,
    },
    tableNumber: {
      type: String,
      default: 'Walk-In',
      trim: true,
    },
    orderSource: {
      type: String,
      enum: ['qr', 'pos'],
      default: 'qr',
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
    },
    restaurantSnapshot: {
      name: { type: String, required: true },
      logo: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      address: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      country: { type: String, default: '' },
      gstNumber: { type: String, default: '' },
      currency: { type: String, default: 'INR' },
    },
    items: {
      type: [invoiceItemSchema],
      required: true,
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    discountReason: { type: String, default: '' },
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
    grandTotal: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    remainingBalance: { type: Number, required: true, min: 0 },
    refundedAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: INVOICE_PAYMENT_STATUSES,
      default: 'UNPAID',
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'void'],
      default: 'active',
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    billedAt: {
      type: Date,
      default: Date.now,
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

// Prevent duplicate active invoices for the same order or billing session
invoiceSchema.index(
  { orderId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
invoiceSchema.index(
  { billingSessionId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'active',
      billingSessionId: { $type: 'objectId' },
    },
  }
);
invoiceSchema.index({ restaurantId: 1, createdAt: -1 });

export const Invoice = mongoose.model('Invoice', invoiceSchema);
