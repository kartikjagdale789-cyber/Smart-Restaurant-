import mongoose from 'mongoose';

export const TABLE_STATUSES = ['available', 'occupied', 'reserved', 'cleaning'];

const restaurantTableSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    tableNumber: {
      type: String,
      required: [true, 'Table number is required'],
      trim: true,
      maxlength: [30, 'Table number cannot exceed 30 characters'],
    },
    seatingCapacity: {
      type: Number,
      required: [true, 'Seating capacity is required'],
      min: [1, 'Seating capacity must be at least 1'],
      max: [50, 'Seating capacity cannot exceed 50'],
    },
    section: {
      type: String,
      default: 'Main Hall',
      trim: true,
      maxlength: [60, 'Section name cannot exceed 60 characters'],
    },
    assignedWaiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: TABLE_STATUSES,
      default: 'available',
      index: true,
    },
    qrTokenHash: {
      type: String,
      default: null,
      select: false,
      index: true,
    },
    qrTokenEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    qrGeneratedAt: {
      type: Date,
      default: null,
    },
    qrRevoked: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.qrTokenHash;
        delete ret.qrTokenEncrypted;
        delete ret.__v;
        return ret;
      },
    },
  }
);

restaurantTableSchema.index({ restaurantId: 1, tableNumber: 1 }, { unique: true });

export const RestaurantTable = mongoose.model('RestaurantTable', restaurantTableSchema);
