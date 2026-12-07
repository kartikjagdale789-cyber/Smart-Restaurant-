import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';

async function validateCategoryOwnership(restaurantId, categoryId) {
  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new AppError('Invalid category ID.', 400);
  }
  const category = await Category.findById(categoryId);
  if (!category || category.restaurantId.toString() !== restaurantId.toString()) {
    throw new AppError('Selected category does not belong to your restaurant.', 400);
  }
  return category;
}

export async function createMenuItem(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  await validateCategoryOwnership(restaurantId, payload.categoryId);

  const { restaurantId: _ignored, ...rest } = payload;
  const item = await MenuItem.create({
    ...rest,
    restaurantId,
  });

  return item.populate('categoryId', 'name isActive');
}

export async function listMenuItems(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

  const filter = { restaurantId };

  if (query.categoryId && mongoose.Types.ObjectId.isValid(query.categoryId)) {
    filter.categoryId = query.categoryId;
  }
  if (query.foodType) {
    filter.foodType = query.foodType;
  }
  if (query.availability) {
    filter['availability.status'] = query.availability;
  }
  if (query.featured === 'true') {
    filter.isFeatured = true;
  }
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { shortDescription: regex }, { ingredients: regex }];
  }

  const [items, total, summaryDocs] = await Promise.all([
    MenuItem.find(filter)
      .populate('categoryId', 'name isActive displayOrder')
      .sort({ isFeatured: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    MenuItem.countDocuments(filter),
    MenuItem.find({ restaurantId }).select('availability.status isFeatured isBestseller'),
  ]);

  let availableCount = 0;
  let unavailableCount = 0;
  let featuredCount = 0;
  for (const doc of summaryDocs) {
    if (doc.availability?.status === 'available') availableCount += 1;
    else unavailableCount += 1;
    if (doc.isFeatured) featuredCount += 1;
  }

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    summary: {
      totalItems: summaryDocs.length,
      availableCount,
      unavailableCount,
      featuredCount,
    },
  };
}

export async function getMenuItemById(actor, itemId) {
  const item = await MenuItem.findById(itemId).populate('categoryId', 'name isActive');
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }
  assertSameTenant(actor, item.restaurantId);
  return item;
}

export async function updateMenuItem(actor, itemId, payload) {
  const item = await MenuItem.findById(itemId);
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }
  assertSameTenant(actor, item.restaurantId);

  if (payload.categoryId) {
    await validateCategoryOwnership(item.restaurantId, payload.categoryId);
  }

  const nextPrice = payload.price !== undefined ? payload.price : item.price;
  const nextDiscount =
    payload.discountedPrice !== undefined ? payload.discountedPrice : item.discountedPrice;
  if (nextDiscount !== null && nextDiscount !== undefined && nextDiscount > nextPrice) {
    throw new AppError('Discounted price cannot exceed regular price.', 400);
  }

  if (payload.availability) {
    item.availability = {
      ...item.availability?.toObject?.(),
      ...payload.availability,
      isAvailable: payload.availability.status === 'available',
    };
    delete payload.availability;
  }

  Object.assign(item, payload);
  await item.save();
  return item.populate('categoryId', 'name isActive');
}

export async function updateMenuItemAvailability(actor, itemId, availabilityPayload) {
  const item = await MenuItem.findById(itemId);
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }
  assertSameTenant(actor, item.restaurantId);

  item.availability = {
    ...item.availability?.toObject?.(),
    ...availabilityPayload,
    isAvailable: availabilityPayload.status === 'available',
  };

  await item.save();
  return item.populate('categoryId', 'name isActive');
}

export async function deleteMenuItem(actor, itemId) {
  const item = await MenuItem.findById(itemId);
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }
  assertSameTenant(actor, item.restaurantId);

  await item.deleteOne();
  return { deletedId: itemId };
}
