import mongoose from 'mongoose';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

export const MOVEMENT_TYPES = [
  'STOCK_IN',
  'STOCK_OUT',
  'ADJUSTMENT',
  'WASTAGE',
  'ORDER_DEDUCTION',
  'CANCELLATION_REVERSAL',
  'PURCHASE_IN',
];

const stockMovementSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    ingredientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
      index: true,
    },
    movementType: {
      type: String,
      required: true,
      enum: MOVEMENT_TYPES,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    quantityChange: {
      type: Number,
      required: true,
    },
    unit: {
      type: String,
      required: true,
      enum: ALLOWED_UNITS,
    },
    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    newQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unitPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      default: null,
      index: true,
    },
    invoiceNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    movementDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    performedBy: {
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

stockMovementSchema.index({ restaurantId: 1, createdAt: -1 });
stockMovementSchema.index({ restaurantId: 1, ingredientId: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
