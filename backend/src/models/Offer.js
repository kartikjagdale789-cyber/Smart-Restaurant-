import mongoose from 'mongoose';

const comboConfigSchema = new mongoose.Schema(
  {
    buyQuantity: {
      type: Number,
      default: 2,
      min: 1,
    },
    getQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },
    comboPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    rewardItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MenuItem',
      default: null,
    },
  },
  { _id: false }
);

const offerSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Offer title is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    offerType: {
      type: String,
      enum: ['percentage', 'fixed', 'combo'],
      required: true,
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0,
    },
    applicableItems: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' }],
      default: [],
    },
    comboConfig: {
      type: comboConfigSchema,
      default: null,
    },
    minimumOrderValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

offerSchema.index({ restaurantId: 1, isActive: 1, startDate: 1, endDate: 1 });

export const Offer = mongoose.model('Offer', offerSchema);
