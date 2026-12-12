import mongoose from 'mongoose';

const consumedIngredientSchema = new mongoose.Schema(
  {
    ingredientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
    },
    ingredientName: { type: String, required: true },
    deductedQuantity: { type: Number, required: true, min: 0 },
    shortageQuantity: { type: Number, default: 0, min: 0 },
    stockUnit: { type: String, required: true },
  },
  { _id: false }
);

const stockConsumptionSchema = new mongoose.Schema(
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
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['CONSUMED', 'PARTIAL_SHORTAGE', 'NO_RECIPES', 'REVERSED'],
      default: 'CONSUMED',
      index: true,
    },
    triggerEvent: {
      type: String,
      enum: ['ORDER_CONFIRMED', 'POS_ORDER_CREATED'],
      default: 'ORDER_CONFIRMED',
    },
    deductedIngredients: {
      type: [consumedIngredientSchema],
      default: [],
    },
    missingRecipeMenuItems: {
      type: [
        {
          menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
          name: { type: String },
          _id: false,
        },
      ],
      default: [],
    },
    shortageAlerts: {
      type: [
        {
          ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' },
          ingredientName: { type: String },
          requiredQty: { type: Number },
          availableQty: { type: Number },
          unit: { type: String },
          _id: false,
        },
      ],
      default: [],
    },
    consumedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    consumedAt: {
      type: Date,
      default: Date.now,
    },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reversedAt: {
      type: Date,
      default: null,
    },
    reversalReason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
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

stockConsumptionSchema.index({ restaurantId: 1, orderId: 1 }, { unique: true });

export const StockConsumption = mongoose.model('StockConsumption', stockConsumptionSchema);
