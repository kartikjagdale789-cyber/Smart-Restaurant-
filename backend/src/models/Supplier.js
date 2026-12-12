import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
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
    contactPerson: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: 25,
    },
    email: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    address: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    gstin: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
      maxlength: 20,
    },
    suppliedIngredientIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' }],
      default: [],
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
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
        delete ret.nameLower;
        return ret;
      },
    },
  }
);

supplierSchema.pre('validate', function syncNameLower(next) {
  if (this.name) {
    this.nameLower = this.name.trim().toLowerCase();
  }
  next();
});

supplierSchema.index({ restaurantId: 1, nameLower: 1 }, { unique: true });

export const Supplier = mongoose.model('Supplier', supplierSchema);
