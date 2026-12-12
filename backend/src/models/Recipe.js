import mongoose from 'mongoose';
import { ALLOWED_UNITS } from '../utils/unitConverter.js';

const recipeIngredientSchema = new mongoose.Schema(
  {
    ingredientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Ingredient quantity is required'],
      min: [0.0001, 'Ingredient quantity must be greater than zero'],
    },
    unit: {
      type: String,
      required: [true, 'Measurement unit is required'],
      enum: ALLOWED_UNITS,
    },
  },
  { _id: false }
);

const recipeSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    menuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: [true, 'Linked menu item is required'],
    },
    recipeName: {
      type: String,
      required: [true, 'Recipe name is required'],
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
    ingredients: {
      type: [recipeIngredientSchema],
      required: true,
      validate: [
        (val) => Array.isArray(val) && val.length > 0,
        'Recipe must contain at least one ingredient',
      ],
    },
    preparationInstructions: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    estimatedPrepTime: {
      type: Number,
      default: 15,
      min: [1, 'Estimated preparation time must be at least 1 minute'],
      max: [600, 'Estimated preparation time cannot exceed 600 minutes'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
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

recipeSchema.index({ restaurantId: 1, menuItemId: 1 }, { unique: true });

export const Recipe = mongoose.model('Recipe', recipeSchema);
