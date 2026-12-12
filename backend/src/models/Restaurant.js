import mongoose from 'mongoose';

const restaurantSettingsSchema = new mongoose.Schema(
  {
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    taxEnabled: {
      type: Boolean,
      default: true,
    },
    defaultTaxRate: {
      type: Number,
      default: 5,
      min: 0,
      max: 50,
    },
    cgstRate: {
      type: Number,
      default: 2.5,
      min: 0,
      max: 25,
    },
    sgstRate: {
      type: Number,
      default: 2.5,
      min: 0,
      max: 25,
    },
    serviceChargeEnabled: {
      type: Boolean,
      default: false,
    },
    serviceChargeRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 30,
    },
    roundingMode: {
      type: String,
      enum: ['two_decimals', 'nearest_integer'],
      default: 'two_decimals',
    },
    invoicePrefix: {
      type: String,
      default: 'INV',
      trim: true,
      uppercase: true,
      maxlength: 10,
    },
    orderNotifications: {
      type: Boolean,
      default: true,
    },
    lowStockAlerts: {
      type: Boolean,
      default: true,
    },
    insufficientStockPolicy: {
      type: String,
      enum: ['block', 'allow_shortage'],
      default: 'block',
    },
    reservationSlotMinutes: {
      type: Number,
      default: 90,
      min: 30,
      max: 360,
    },
  },
  { _id: false }
);

const restaurantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Restaurant name is required'],
      trim: true,
      minlength: [2, 'Restaurant name must be at least 2 characters'],
      maxlength: [120, 'Restaurant name cannot exceed 120 characters'],
    },
    slug: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    logo: {
      type: String,
      default: '',
      trim: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Restaurant owner is required'],
      index: true,
    },
    email: {
      type: String,
      required: [true, 'Restaurant email is required'],
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid restaurant email'],
    },
    phone: {
      type: String,
      required: [true, 'Restaurant phone number is required'],
      trim: true,
      maxlength: [25, 'Phone number cannot exceed 25 characters'],
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
      maxlength: [250, 'Address cannot exceed 250 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [80, 'City cannot exceed 80 characters'],
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      maxlength: [80, 'State cannot exceed 80 characters'],
    },
    country: {
      type: String,
      required: [true, 'Country is required'],
      trim: true,
      default: 'India',
      maxlength: [80, 'Country cannot exceed 80 characters'],
    },
    gstNumber: {
      type: String,
      default: '',
      uppercase: true,
      trim: true,
      maxlength: [20, 'GST number cannot exceed 20 characters'],
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: 'INR',
      enum: {
        values: ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD'],
        message: 'Unsupported currency code',
      },
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
      index: true,
    },
    settings: {
      type: restaurantSettingsSchema,
      default: () => ({}),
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
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export function slugifyName(name) {
  return String(name || 'restaurant')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'restaurant';
}

restaurantSchema.pre('validate', async function ensureSlug(next) {
  if (!this.slug && this.name) {
    const base = slugifyName(this.name);
    let candidate = base;
    let counter = 1;
    while (
      await mongoose.models.Restaurant.exists({
        slug: candidate,
        _id: { $ne: this._id },
      })
    ) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    this.slug = candidate;
  }
  next();
});

export const Restaurant = mongoose.model('Restaurant', restaurantSchema);
