import mongoose from 'mongoose';

export const RESERVATION_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
];

const reservationSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    reservationNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    customerPhone: {
      type: String,
      required: [true, 'Customer phone number is required'],
      trim: true,
      maxlength: 25,
    },
    guestCount: {
      type: Number,
      required: [true, 'Number of guests is required'],
      min: [1, 'At least 1 guest is required'],
      max: [50, 'Guest count cannot exceed 50'],
    },
    dateKey: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Reservation date must be YYYY-MM-DD'],
      index: true,
    },
    timeSlot: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Reservation time must be HH:mm'],
    },
    durationMinutes: {
      type: Number,
      default: 90,
      min: 30,
      max: 360,
    },
    startAt: {
      type: Date,
      required: true,
      index: true,
    },
    endAt: {
      type: Date,
      required: true,
      index: true,
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestaurantTable',
      required: [true, 'Selected table is required'],
      index: true,
    },
    tableNumber: {
      type: String,
      default: '',
      trim: true,
    },
    specialRequests: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: RESERVATION_STATUSES,
      default: 'PENDING',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

reservationSchema.index({ restaurantId: 1, tableId: 1, startAt: 1, endAt: 1 });
reservationSchema.index({ restaurantId: 1, dateKey: 1, status: 1 });

export const Reservation = mongoose.model('Reservation', reservationSchema);
