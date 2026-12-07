import mongoose from 'mongoose';

export const TICKET_STATUSES = ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'CANCELLED'];
export const TICKET_PRIORITIES = ['Normal', 'High', 'Urgent'];

const ticketItemSchema = new mongoose.Schema(
  {
    orderItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    menuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: true,
    },
    name: { type: String, required: true, trim: true },
    foodType: { type: String, enum: ['veg', 'non_veg', 'vegan'], default: 'veg' },
    quantity: { type: Number, required: true, min: 1 },
    portionName: { type: String, default: 'Regular' },
    spiceLevel: { type: String, default: '' },
    preparationTime: { type: Number, default: 15, min: 1 },
    customizations: {
      type: [
        {
          groupName: String,
          selectedOptions: [
            {
              label: String,
              additionalPrice: Number,
              _id: false,
            },
          ],
          _id: false,
        },
      ],
      default: [],
    },
    specialInstructions: { type: String, default: '' },
  },
  { _id: false }
);

const kitchenTicketSchema = new mongoose.Schema(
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
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestaurantTable',
      required: true,
    },
    tableNumber: {
      type: String,
      required: true,
      trim: true,
    },
    kitchenStationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'KitchenStation',
      required: true,
      index: true,
    },
    stationName: {
      type: String,
      required: true,
      trim: true,
    },
    items: {
      type: [ticketItemSchema],
      required: true,
      validate: [(v) => Array.isArray(v) && v.length > 0, 'Ticket must have at least one item'],
    },
    specialInstructions: {
      type: String,
      default: '',
      trim: true,
    },
    usedFallbackStation: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'NEW',
      index: true,
    },
    priority: {
      type: String,
      enum: TICKET_PRIORITIES,
      default: 'Normal',
      index: true,
    },
    estimatedPreparationTime: {
      type: Number,
      default: 15,
      min: 1,
    },
    acceptedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    readyAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDelayed: { type: Boolean, default: false, index: true },
    delayNotifiedAt: { type: Date, default: null },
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

// Guarantees at most one ticket per (order, kitchenStation)
kitchenTicketSchema.index({ orderId: 1, kitchenStationId: 1 }, { unique: true });
kitchenTicketSchema.index({ restaurantId: 1, kitchenStationId: 1, status: 1, createdAt: -1 });

export const KitchenTicket = mongoose.model('KitchenTicket', kitchenTicketSchema);
