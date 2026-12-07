import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';

export async function createCategory(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);

  const existing = await Category.findOne({
    restaurantId,
    name: { $regex: new RegExp(`^${payload.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
  });
  if (existing) {
    throw new AppError('A category with this name already exists in your restaurant.', 409);
  }

  return Category.create({
    restaurantId,
    name: payload.name,
    description: payload.description || '',
    image: payload.image || '',
    displayOrder: payload.displayOrder ?? 0,
    isActive: payload.isActive ?? true,
  });
}

export async function listCategories(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };

  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  const categories = await Category.find(filter).sort({ displayOrder: 1, createdAt: 1 });

  // Attach item counts per category for admin overview
  const counts = await MenuItem.aggregate([
    { $match: { restaurantId: categories[0]?.restaurantId || undefined } },
    { $group: { _id: '$categoryId', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
  return categories.map((cat) => ({
    ...cat.toJSON(),
    itemCount: countMap.get(cat._id.toString()) || 0,
  }));
}

export async function updateCategory(actor, categoryId, payload) {
  const category = await Category.findById(categoryId);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }
  assertSameTenant(actor, category.restaurantId);

  if (payload.name && payload.name.toLowerCase() !== category.name.toLowerCase()) {
    const duplicate = await Category.findOne({
      restaurantId: category.restaurantId,
      _id: { $ne: category._id },
      name: { $regex: new RegExp(`^${payload.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (duplicate) {
      throw new AppError('Another category with this name already exists.', 409);
    }
  }

  const { restaurantId: _ignored, ...updateData } = payload;
  Object.assign(category, updateData);
  await category.save();
  return category;
}

export async function deleteCategory(actor, categoryId) {
  const category = await Category.findById(categoryId);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }
  assertSameTenant(actor, category.restaurantId);

  const attachedItems = await MenuItem.countDocuments({
    restaurantId: category.restaurantId,
    categoryId: category._id,
  });
  if (attachedItems > 0) {
    throw new AppError(
      `Cannot delete category with ${attachedItems} menu item(s). Reassign or delete those items first.`,
      400
    );
  }

  await category.deleteOne();
  return { deletedId: categoryId };
}
