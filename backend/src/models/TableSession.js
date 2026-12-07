import mongoose from 'mongoose';

const tableSessionSchema = new mongoose.Schema(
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
    sessionTokenHash: {
      type: String,
      required: true,
      select: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'closed'],
      default: 'active',
      index: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.sessionTokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

tableSessionSchema.index({ restaurantId: 1, tableId: 1, status: 1 });

export const TableSession = mongoose.model('TableSession', tableSessionSchema);
