import mongoose from 'mongoose';

export const EMPLOYEE_DEPARTMENTS = [
  'Management',
  'Front of House',
  'Kitchen',
  'Billing & POS',
  'Inventory & Procurement',
  'General',
];

export const EMPLOYMENT_STATUSES = ['active', 'on_leave', 'inactive'];

const employeeProfileSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    employeeCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 30,
    },
    department: {
      type: String,
      enum: EMPLOYEE_DEPARTMENTS,
      default: 'General',
    },
    designation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    address: {
      type: String,
      default: '',
      trim: true,
      maxlength: 250,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    employmentStatus: {
      type: String,
      enum: EMPLOYMENT_STATUSES,
      default: 'active',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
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

employeeProfileSchema.index({ restaurantId: 1, employeeCode: 1 }, { unique: true });
employeeProfileSchema.index({ restaurantId: 1, employmentStatus: 1 });

export const EmployeeProfile = mongoose.model('EmployeeProfile', employeeProfileSchema);
