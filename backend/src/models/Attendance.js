import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    employeeUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'dateKey must be YYYY-MM-DD'],
      index: true,
    },
    checkInAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    checkOutAt: {
      type: Date,
      default: null,
    },
    workedMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['checked_in', 'checked_out'],
      default: 'checked_in',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    markedBy: {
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

attendanceSchema.index({ restaurantId: 1, employeeUserId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ restaurantId: 1, dateKey: 1, status: 1 });

export const Attendance = mongoose.model('Attendance', attendanceSchema);
