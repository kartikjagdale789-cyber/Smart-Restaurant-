import mongoose from 'mongoose';

const orderItemCustomizationSchema = new mongoose.Schema(
  {
    groupName: { type: String, required: true, trim: true },
    selectedOptions: [
      {
        label: { type: String, required: true, trim: true },
        additionalPrice: { type: Number, required: true, min: 0 },
        _id: false,
      },
    ],
  },
  { _id: false }
);

const orderItemSnapshotSchema = new mongoose.Schema(
  {
    menuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    image: { type: String, default: '' },
    foodType: { type: String, enum: ['veg', 'non_veg', 'vegan'], default: 'veg' },
    kitchenStationId: { type: String, default: 'Main Kitchen' },
    portionName: { type: String, default: 'Regular' },
    baseUnitPrice: { type: Number, required: true, min: 0 },
    customizations: { type: [orderItemCustomizationSchema], default: [] },
    spiceLevel: { type: String, default: '' },
    preparationTime: { type: Number, default: 15, min: 1 },
    specialInstructions: { type: String, default: '', maxlength: 300 },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    prepStatus: {
      type: String,
      enum: ['queued', 'accepted', 'preparing', 'ready', 'served', 'cancelled'],
      default: 'queued',
    },
  },
  { _id: true }
);

const orderSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    tableNumber: {
      type: String,
      required: true,
      trim: true,
    },
    tableSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TableSession',
      required: true,
      index: true,
    },
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
    },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
      validate: [(v) => Array.isArray(v) && v.length > 0, 'Order must contain at least one item'],
    },
    appliedOffers: {
      type: [
        {
          offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer' },
          title: { type: String },
          offerType: { type: String },
          discountAmount: { type: Number, min: 0 },
          _id: false,
        },
      ],
      default: [],
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    orderStatus: {
      type: String,
      enum: [
        'pending_verification',
        'accepted',
        'sent_to_kitchen',
        'preparing',
        'ready',
        'served',
        'rejected',
        'cancelled',
        'completed',
      ],
      default: 'pending_verification',
      index: true,
    },
    staffApprovalStatus: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    kitchenStatus: {
      type: String,
      enum: ['not_sent', 'queued', 'preparing', 'ready', 'cancelled'],
      default: 'not_sent',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Normal', 'High', 'Urgent'],
      default: 'Normal',
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acceptedAt: { type: Date, default: null },
    sentToKitchenAt: { type: Date, default: null },
    kitchenTicketIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'KitchenTicket' }],
      default: [],
    },
    readyAt: { type: Date, default: null },
    servedAt: { type: Date, default: null },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'pending', 'partial', 'paid', 'refunded'],
      default: 'unpaid',
      index: true,
    },
    specialInstructions: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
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

orderSchema.index(
  { tableSessionId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
orderSchema.index({ restaurantId: 1, orderStatus: 1, createdAt: -1 });

export const Order = mongoose.model('Order', orderSchema);
