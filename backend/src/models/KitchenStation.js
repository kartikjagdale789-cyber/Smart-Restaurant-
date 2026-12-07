import mongoose from 'mongoose';

export const DEFAULT_KITCHEN_STATIONS = [
  {
    name: 'Indian Kitchen',
    description: 'Curries, tandoor, biryani, and Indian breads',
    defaultPreparationTime: 18,
    isDefault: false,
  },
  {
    name: 'Chinese Kitchen',
    description: 'Wok noodles, fried rice, starters, and soups',
    defaultPreparationTime: 15,
    isDefault: false,
  },
  {
    name: 'Pizza Station',
    description: 'Wood-fired pizzas, pastas, and garlic breads',
    defaultPreparationTime: 16,
    isDefault: false,
  },
  {
    name: 'Beverage Counter',
    description: 'Mocktails, coffees, shakes, and soft drinks',
    defaultPreparationTime: 5,
    isDefault: false,
  },
  {
    name: 'Dessert Counter',
    description: 'Pastries, ice creams, and plated desserts',
    defaultPreparationTime: 7,
    isDefault: false,
  },
  {
    name: 'Main Kitchen',
    description: 'Default fallback kitchen station for general dishes',
    defaultPreparationTime: 15,
    isDefault: true,
  },
];

const kitchenStationSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Station name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    assignedEmployees: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    defaultPreparationTime: {
      type: Number,
      default: 15,
      min: 1,
      max: 180,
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

kitchenStationSchema.index({ restaurantId: 1, name: 1 }, { unique: true });

export const KitchenStation = mongoose.model('KitchenStation', kitchenStationSchema);
