import mongoose from 'mongoose';

export const FOOD_TYPES = ['veg', 'non_veg', 'vegan'];
export const SPICE_LEVELS = ['No Spice', 'Mild', 'Medium', 'Spicy', 'Extra Spicy'];
export const ALLERGEN_OPTIONS = [
  'Milk / Dairy',
  'Peanuts',
  'Tree Nuts',
  'Gluten',
  'Soy',
  'Eggs',
  'Fish',
  'Shellfish',
  'Sesame',
];
export const KITCHEN_STATIONS = [
  'Indian Kitchen',
  'Chinese Kitchen',
  'Pizza Station',
  'Beverage Counter',
  'Dessert Counter',
  'Grill & Burgers',
  'Main Kitchen',
];

const portionSizeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const customizationOptionSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    additionalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: true }
);

const customizationGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    required: {
      type: Boolean,
      default: false,
    },
    minSelections: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxSelections: {
      type: Number,
      default: 1,
      min: 1,
    },
    options: {
      type: [customizationOptionSchema],
      default: [],
    },
  },
  { _id: true }
);

const availabilitySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['available', 'unavailable', 'disabled'],
      default: 'available',
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    scheduleEnabled: {
      type: Boolean,
      default: false,
    },
    startTime: {
      type: String,
      default: '08:00',
      trim: true,
    },
    endTime: {
      type: String,
      default: '23:00',
      trim: true,
    },
  },
  { _id: false }
);

const menuItemSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Food item name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    shortDescription: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    images: {
      type: [String],
      default: [],
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    discountedPrice: {
      type: Number,
      default: null,
      min: [0, 'Discounted price cannot be negative'],
    },
    foodType: {
      type: String,
      enum: FOOD_TYPES,
      default: 'veg',
      index: true,
    },
    ingredients: {
      type: [String],
      default: [],
    },
    allergens: {
      type: [String],
      default: [],
    },
    allergenVerified: {
      type: Boolean,
      default: false,
    },
    spiceLevel: {
      type: String,
      enum: SPICE_LEVELS,
      default: 'Mild',
    },
    spiceLevels: {
      type: [String],
      default: [],
    },
    portionSizes: {
      type: [portionSizeSchema],
      default: [],
    },
    customizationGroups: {
      type: [customizationGroupSchema],
      default: [],
    },
    preparationTime: {
      type: Number,
      default: 15,
      min: 1,
      max: 240,
    },
    kitchenStationId: {
      type: String,
      default: 'Main Kitchen',
      trim: true,
    },
    availability: {
      type: availabilitySchema,
      default: () => ({}),
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isBestseller: {
      type: Boolean,
      default: false,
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

menuItemSchema.index({ restaurantId: 1, categoryId: 1 });
menuItemSchema.index({ restaurantId: 1, 'availability.status': 1 });

/**
 * Evaluates whether a menu item is currently orderable (including optional schedule).
 */
menuItemSchema.methods.isCurrentlyOrderable = function isCurrentlyOrderable(now = new Date()) {
  if (!this.availability || !this.availability.isAvailable || this.availability.status !== 'available') {
    return false;
  }
  if (!this.availability.scheduleEnabled) {
    return true;
  }
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const current = `${hh}:${mm}`;
  const start = this.availability.startTime || '00:00';
  const end = this.availability.endTime || '23:59';
  if (start <= end) {
    return current >= start && current <= end;
  }
  return current >= start || current <= end;
};

export const MenuItem = mongoose.model('MenuItem', menuItemSchema);
