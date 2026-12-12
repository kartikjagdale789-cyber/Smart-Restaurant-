import mongoose from 'mongoose';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

export const STOCK_STATUSES = ['AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK'];

export function computeStockStatus(availableQuantity, minStockLevel) {
  const qty = Number(availableQuantity || 0);
  const minLevel = Number(minStockLevel || 0);
  if (qty <= 0) return 'OUT_OF_STOCK';
  if (qty <= minLevel) return 'LOW_STOCK';
  return 'AVAILABLE';
}

const ingredientSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Ingredient name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    nameLower: {
      type: String,
      lowercase: true,
      trim: true,
      select: false,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 80,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    unit: {
      type: String,
      required: [true, 'Measurement unit is required'],
      enum: {
        values: ALLOWED_UNITS,
        message: 'Unit must be one of kg, gram, litre, ml, piece, packet',
      },
    },
    availableQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Available quantity cannot be negative'],
    },
    minStockLevel: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Minimum stock level cannot be negative'],
    },
    maxStockLevel: {
      type: Number,
      default: null,
      min: [0, 'Maximum stock level cannot be negative'],
    },
    purchasePrice: {
      type: Number,
      default: 0,
      min: [0, 'Purchase price cannot be negative'],
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
      index: true,
    },
    storageLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    stockStatus: {
      type: String,
      enum: STOCK_STATUSES,
      default: 'AVAILABLE',
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastStockUpdateAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.nameLower;
        return ret;
      },
    },
  }
);

ingredientSchema.pre('validate', function syncDerivedFields(next) {
  if (this.name) {
    this.nameLower = this.name.trim().toLowerCase();
  }
  this.stockStatus = computeStockStatus(this.availableQuantity, this.minStockLevel);
  next();
});

ingredientSchema.index({ restaurantId: 1, nameLower: 1 }, { unique: true });
ingredientSchema.index({ restaurantId: 1, stockStatus: 1, isActive: 1 });

export const Ingredient = mongoose.model('Ingredient', ingredientSchema);
