import mongoose from 'mongoose';
import { Ingredient, computeStockStatus } from '../models/Ingredient.js';
import { Purchase } from '../models/Purchase.js';
import { Recipe } from '../models/Recipe.js';
import { StockMovement } from '../models/StockMovement.js';
import { Supplier } from '../models/Supplier.js';
import { User } from '../models/User.js';
import { emitStaffEvent } from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { convertQuantity, roundQty } from '../utils/unitConverter.js';
import { recordActivity } from './activityLogService.js';
import { createNotification } from './notificationService.js';

async function validateSupplierIfProvided(restaurantId, supplierId) {
  if (!supplierId) return null;
  if (!mongoose.Types.ObjectId.isValid(supplierId)) {
    throw new AppError('Invalid supplier ID.', 400);
  }
  const supplier = await Supplier.findById(supplierId);
  if (!supplier || supplier.restaurantId.toString() !== restaurantId.toString()) {
    throw new AppError('Selected supplier does not belong to your restaurant.', 400);
  }
  return supplier._id;
}

async function notifyIfLowOrOutOfStock(ingredient) {
  if (!ingredient || !ingredient.isActive) return;
  if (!['LOW_STOCK', 'OUT_OF_STOCK'].includes(ingredient.stockStatus)) return;

  const isOut = ingredient.stockStatus === 'OUT_OF_STOCK';
  const title = isOut
    ? `Out of Stock: ${ingredient.name}`
    : `Low Stock Alert: ${ingredient.name}`;
  const message = isOut
    ? `${ingredient.name} is completely out of stock (0 ${ingredient.unit}).`
    : `${ingredient.name} dropped to ${ingredient.availableQuantity} ${ingredient.unit} (minimum ${ingredient.minStockLevel} ${ingredient.unit}).`;

  await createNotification({
    restaurantId: ingredient.restaurantId,
    recipientRole: 'manager',
    type: isOut ? 'out_of_stock_alert' : 'low_stock_alert',
    title,
    message,
  });

  emitStaffEvent(ingredient.restaurantId, 'inventory:alert', {
    ingredientId: ingredient._id.toString(),
    name: ingredient.name,
    stockStatus: ingredient.stockStatus,
    availableQuantity: ingredient.availableQuantity,
    minStockLevel: ingredient.minStockLevel,
    unit: ingredient.unit,
  });
}

/**
 * Atomically applies a stock delta (+ or -) or explicit target adjustment,
 * preventing negative quantities and preserving StockMovement audit logs.
 */
export async function applyAtomicIngredientDelta({
  restaurantId,
  ingredientId,
  deltaInStockUnit = null,
  setToQuantity = null,
  allowZeroFloor = false,
  movementType,
  displayQuantity = null,
  displayUnit = null,
  unitPrice = null,
  supplierId = null,
  orderId = null,
  purchaseId = null,
  invoiceNumber = '',
  reason = '',
  notes = '',
  movementDate = new Date(),
  performedBy = null,
  emitAlerts = true,
}) {
  if (!mongoose.Types.ObjectId.isValid(ingredientId)) {
    throw new AppError('Invalid ingredient ID.', 400);
  }

  let updatedIngredient = null;
  let previousQuantity = 0;
  let newQuantity = 0;
  let actualDelta = 0;

  if (setToQuantity !== null && setToQuantity !== undefined) {
    const targetQty = roundQty(Number(setToQuantity), 4);
    if (Number.isNaN(targetQty) || targetQty < 0) {
      throw new AppError('Adjusted quantity cannot be negative.', 400);
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const current = await Ingredient.findOne({ _id: ingredientId, restaurantId });
      if (!current) {
        throw new AppError('Ingredient not found.', 404);
      }

      const nextStatus = computeStockStatus(targetQty, current.minStockLevel);
      const res = await Ingredient.findOneAndUpdate(
        {
          _id: ingredientId,
          restaurantId,
          availableQuantity: current.availableQuantity,
        },
        {
          $set: {
            availableQuantity: targetQty,
            stockStatus: nextStatus,
            lastStockUpdateAt: new Date(),
          },
        },
        { new: true }
      );
      if (res) {
        updatedIngredient = res;
        previousQuantity = current.availableQuantity;
        newQuantity = res.availableQuantity;
        actualDelta = roundQty(newQuantity - previousQuantity, 4);
        break;
      }
    }

    if (!updatedIngredient) {
      throw new AppError('Stock changed concurrently. Please retry adjustment.', 409);
    }
  } else {
    const delta = roundQty(Number(deltaInStockUnit || 0), 4);
    if (Number.isNaN(delta) || delta === 0) {
      throw new AppError('Quantity change must be non-zero.', 400);
    }

    if (delta < 0) {
      const deduct = Math.abs(delta);
      updatedIngredient = await Ingredient.findOneAndUpdate(
        {
          _id: ingredientId,
          restaurantId,
          availableQuantity: { $gte: deduct },
        },
        {
          $inc: { availableQuantity: -deduct },
          $set: { lastStockUpdateAt: new Date() },
        },
        { new: true }
      );

      if (updatedIngredient) {
        newQuantity = Math.max(0, roundQty(updatedIngredient.availableQuantity, 4));
        previousQuantity = roundQty(newQuantity + deduct, 4);
        actualDelta = -deduct;
      } else {
        const existing = await Ingredient.findOne({ _id: ingredientId, restaurantId });
        if (!existing) {
          throw new AppError('Ingredient not found.', 404);
        }
        if (!allowZeroFloor) {
          throw new AppError(
            `Insufficient stock for '${existing.name}': required ${deduct} ${existing.unit}, available ${existing.availableQuantity} ${existing.unit}.`,
            409
          );
        }
        // Floor at zero when restaurant policy permits partial deduction without negative stock
        const floored = await Ingredient.findOneAndUpdate(
          {
            _id: ingredientId,
            restaurantId,
            availableQuantity: existing.availableQuantity,
          },
          {
            $set: {
              availableQuantity: 0,
              stockStatus: 'OUT_OF_STOCK',
              lastStockUpdateAt: new Date(),
            },
          },
          { new: true }
        );
        if (!floored) {
          throw new AppError('Stock changed concurrently during deduction. Please retry.', 409);
        }
        updatedIngredient = floored;
        previousQuantity = existing.availableQuantity;
        newQuantity = 0;
        actualDelta = -previousQuantity;
      }
    } else {
      const setFields = { lastStockUpdateAt: new Date() };
      if (unitPrice !== null && unitPrice !== undefined && Number(unitPrice) >= 0) {
        setFields.purchasePrice = Number(unitPrice);
      }
      if (supplierId) {
        setFields.supplierId = supplierId;
      }

      updatedIngredient = await Ingredient.findOneAndUpdate(
        { _id: ingredientId, restaurantId },
        {
          $inc: { availableQuantity: delta },
          $set: setFields,
        },
        { new: true }
      );
      if (!updatedIngredient) {
        throw new AppError('Ingredient not found.', 404);
      }
      newQuantity = roundQty(updatedIngredient.availableQuantity, 4);
      previousQuantity = Math.max(0, roundQty(newQuantity - delta, 4));
      actualDelta = delta;
    }

    const derivedStatus = computeStockStatus(newQuantity, updatedIngredient.minStockLevel);
    if (
      updatedIngredient.stockStatus !== derivedStatus ||
      updatedIngredient.availableQuantity !== newQuantity
    ) {
      updatedIngredient = await Ingredient.findByIdAndUpdate(
        updatedIngredient._id,
        {
          $set: {
            availableQuantity: newQuantity,
            stockStatus: derivedStatus,
          },
        },
        { new: true }
      );
    }
  }

  const effectiveUnit = displayUnit || updatedIngredient.unit;
  const effectiveQty =
    displayQuantity !== null && displayQuantity !== undefined
      ? roundQty(Math.abs(Number(displayQuantity)), 4)
      : roundQty(Math.abs(actualDelta), 4);
  const effectiveUnitPrice =
    unitPrice !== null && unitPrice !== undefined
      ? Number(unitPrice)
      : Number(updatedIngredient.purchasePrice || 0);

  const movement = await StockMovement.create({
    restaurantId,
    ingredientId: updatedIngredient._id,
    movementType,
    quantity: effectiveQty,
    quantityChange: actualDelta,
    unit: effectiveUnit,
    previousQuantity,
    newQuantity,
    unitPrice: effectiveUnitPrice,
    totalValue: roundQty(Math.abs(actualDelta) * effectiveUnitPrice, 2),
    supplierId: supplierId || updatedIngredient.supplierId || null,
    orderId: orderId || null,
    purchaseId: purchaseId || null,
    invoiceNumber: invoiceNumber || '',
    reason: reason || '',
    notes: notes || '',
    movementDate: movementDate ? new Date(movementDate) : new Date(),
    performedBy: performedBy || null,
  });

  if (emitAlerts) {
    await notifyIfLowOrOutOfStock(updatedIngredient);
    emitStaffEvent(restaurantId, 'inventory:updated', {
      ingredientId: updatedIngredient._id.toString(),
      stockStatus: updatedIngredient.stockStatus,
      availableQuantity: updatedIngredient.availableQuantity,
    });
  }

  return { ingredient: updatedIngredient, movement };
}

export async function listIngredients(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));

  const filter = { restaurantId };
  if (query.category) filter.category = query.category;
  if (query.stockStatus) filter.stockStatus = query.stockStatus;
  if (query.supplierId && mongoose.Types.ObjectId.isValid(query.supplierId)) {
    filter.supplierId = query.supplierId;
  }
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { category: regex }, { storageLocation: regex }];
  }

  const [ingredients, total, allIngredients, recentMovements] = await Promise.all([
    Ingredient.find(filter)
      .populate('supplierId', 'name phone')
      .sort({ stockStatus: -1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Ingredient.countDocuments(filter),
    Ingredient.find({ restaurantId }),
    StockMovement.find({ restaurantId })
      .populate('ingredientId', 'name unit')
      .populate('performedBy', 'fullName role')
      .populate('supplierId', 'name')
      .sort({ createdAt: -1 })
      .limit(10),
  ]);

  let availableStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalStockValue = 0;

  for (const ing of allIngredients) {
    if (!ing.isActive) continue;
    if (ing.stockStatus === 'OUT_OF_STOCK') outOfStockCount += 1;
    else if (ing.stockStatus === 'LOW_STOCK') lowStockCount += 1;
    else availableStockCount += 1;

    totalStockValue += Number(ing.availableQuantity || 0) * Number(ing.purchasePrice || 0);
  }

  return {
    ingredients,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    summary: {
      totalIngredients: allIngredients.length,
      activeIngredients: allIngredients.filter((i) => i.isActive).length,
      availableStockCount,
      lowStockCount,
      outOfStockCount,
      totalStockValue: roundQty(totalStockValue, 2),
      recentMovementsCount: recentMovements.length,
    },
    recentMovements,
  };
}

export async function getIngredientById(actor, ingredientId) {
  if (!mongoose.Types.ObjectId.isValid(ingredientId)) {
    throw new AppError('Invalid ingredient ID.', 400);
  }
  const ingredient = await Ingredient.findById(ingredientId).populate(
    'supplierId',
    'name contactPerson phone email'
  );
  if (!ingredient) {
    throw new AppError('Ingredient not found.', 404);
  }
  assertSameTenant(actor, ingredient.restaurantId);
  return ingredient;
}

export async function createIngredient(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const nameLower = payload.name.trim().toLowerCase();

  const existing = await Ingredient.findOne({ restaurantId, nameLower });
  if (existing) {
    throw new AppError(`Ingredient '${payload.name}' already exists in inventory.`, 409);
  }

  const supplierId = await validateSupplierIfProvided(restaurantId, payload.supplierId);

  const ingredient = await Ingredient.create({
    restaurantId,
    name: payload.name,
    category: payload.category || 'General',
    description: payload.description || '',
    unit: payload.unit,
    availableQuantity: roundQty(payload.availableQuantity ?? 0, 4),
    minStockLevel: roundQty(payload.minStockLevel ?? 0, 4),
    maxStockLevel: payload.maxStockLevel ?? null,
    purchasePrice: Number(payload.purchasePrice ?? 0),
    supplierId,
    storageLocation: payload.storageLocation || '',
    expiryDate: payload.expiryDate ? new Date(payload.expiryDate) : null,
    isActive: payload.isActive ?? true,
    lastStockUpdateAt: new Date(),
  });

  if (ingredient.availableQuantity > 0) {
    await StockMovement.create({
      restaurantId,
      ingredientId: ingredient._id,
      movementType: 'STOCK_IN',
      quantity: ingredient.availableQuantity,
      quantityChange: ingredient.availableQuantity,
      unit: ingredient.unit,
      previousQuantity: 0,
      newQuantity: ingredient.availableQuantity,
      unitPrice: ingredient.purchasePrice,
      totalValue: roundQty(ingredient.availableQuantity * ingredient.purchasePrice, 2),
      supplierId,
      reason: 'Initial opening stock',
      performedBy: actor._id,
    });
  }

  await notifyIfLowOrOutOfStock(ingredient);
  await recordActivity({
    restaurantId,
    actor,
    action: 'INGREDIENT_CREATED',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Added ingredient '${ingredient.name}' (${ingredient.availableQuantity} ${ingredient.unit}).`,
  });

  return ingredient.populate('supplierId', 'name phone');
}

export async function updateIngredient(actor, ingredientId, payload) {
  const ingredient = await Ingredient.findById(ingredientId);
  if (!ingredient) {
    throw new AppError('Ingredient not found.', 404);
  }
  assertSameTenant(actor, ingredient.restaurantId);

  if (payload.name && payload.name.trim().toLowerCase() !== ingredient.name.toLowerCase()) {
    const dup = await Ingredient.findOne({
      restaurantId: ingredient.restaurantId,
      _id: { $ne: ingredient._id },
      nameLower: payload.name.trim().toLowerCase(),
    });
    if (dup) {
      throw new AppError(`Ingredient '${payload.name}' already exists.`, 409);
    }
  }

  if (payload.supplierId !== undefined) {
    ingredient.supplierId = await validateSupplierIfProvided(
      ingredient.restaurantId,
      payload.supplierId
    );
  }

  const { restaurantId: _r, supplierId: _s, expiryDate, availableQuantity, ...rest } = payload;

  // Prevent silent stock edits bypassing adjustment history when quantity changed directly
  const prevQty = ingredient.availableQuantity;
  Object.assign(ingredient, rest);

  if (expiryDate !== undefined) {
    ingredient.expiryDate = expiryDate ? new Date(expiryDate) : null;
  }

  if (availableQuantity !== undefined && roundQty(availableQuantity, 4) !== prevQty) {
    const nextQty = roundQty(availableQuantity, 4);
    ingredient.availableQuantity = nextQty;
    ingredient.lastStockUpdateAt = new Date();
    await ingredient.save();
    await StockMovement.create({
      restaurantId: ingredient.restaurantId,
      ingredientId: ingredient._id,
      movementType: 'ADJUSTMENT',
      quantity: Math.abs(roundQty(nextQty - prevQty, 4)),
      quantityChange: roundQty(nextQty - prevQty, 4),
      unit: ingredient.unit,
      previousQuantity: prevQty,
      newQuantity: nextQty,
      unitPrice: ingredient.purchasePrice,
      totalValue: roundQty(Math.abs(nextQty - prevQty) * ingredient.purchasePrice, 2),
      reason: 'Updated via ingredient details',
      performedBy: actor._id,
    });
  } else {
    await ingredient.save();
  }

  await notifyIfLowOrOutOfStock(ingredient);
  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    action: 'INGREDIENT_UPDATED',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Updated ingredient '${ingredient.name}'.`,
  });

  return ingredient.populate('supplierId', 'name phone');
}

export async function toggleIngredientStatus(actor, ingredientId, isActive) {
  const ingredient = await Ingredient.findById(ingredientId);
  if (!ingredient) {
    throw new AppError('Ingredient not found.', 404);
  }
  assertSameTenant(actor, ingredient.restaurantId);

  ingredient.isActive = Boolean(isActive);
  await ingredient.save();

  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    action: ingredient.isActive ? 'INGREDIENT_ACTIVATED' : 'INGREDIENT_DEACTIVATED',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `${ingredient.isActive ? 'Activated' : 'Deactivated'} ingredient '${ingredient.name}'.`,
  });

  return ingredient.populate('supplierId', 'name phone');
}

export async function deleteIngredient(actor, ingredientId) {
  const ingredient = await Ingredient.findById(ingredientId);
  if (!ingredient) {
    throw new AppError('Ingredient not found.', 404);
  }
  assertSameTenant(actor, ingredient.restaurantId);

  const [recipeRef, movementRef, purchaseRef] = await Promise.all([
    Recipe.countDocuments({
      restaurantId: ingredient.restaurantId,
      'ingredients.ingredientId': ingredient._id,
    }),
    StockMovement.countDocuments({
      restaurantId: ingredient.restaurantId,
      ingredientId: ingredient._id,
    }),
    Purchase.countDocuments({
      restaurantId: ingredient.restaurantId,
      'items.ingredientId': ingredient._id,
    }),
  ]);

  if (recipeRef > 0 || movementRef > 0 || purchaseRef > 0) {
    throw new AppError(
      'Cannot delete an ingredient with linked recipes, purchases, or stock movement history. Deactivate it instead to preserve historical records.',
      400
    );
  }

  await ingredient.deleteOne();
  return { deletedId: ingredientId };
}

export async function getStockAlerts(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const alerts = await Ingredient.find({
    restaurantId,
    isActive: true,
    stockStatus: { $in: ['LOW_STOCK', 'OUT_OF_STOCK'] },
  })
    .populate('supplierId', 'name phone')
    .sort({ stockStatus: -1, availableQuantity: 1 });

  return {
    alerts,
    lowStockItems: alerts.filter((a) => a.stockStatus === 'LOW_STOCK'),
    outOfStockItems: alerts.filter((a) => a.stockStatus === 'OUT_OF_STOCK'),
  };
}

export async function listStockMovements(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));

  const filter = { restaurantId };
  if (query.ingredientId && mongoose.Types.ObjectId.isValid(query.ingredientId)) {
    filter.ingredientId = query.ingredientId;
  }
  if (query.movementType) {
    filter.movementType = query.movementType;
  }
  if (query.from || query.to) {
    filter.movementDate = {};
    if (query.from) filter.movementDate.$gte = new Date(query.from);
    if (query.to) {
      const end = new Date(query.to);
      end.setHours(23, 59, 59, 999);
      filter.movementDate.$lte = end;
    }
  }

  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('ingredientId', 'name unit category')
      .populate('performedBy', 'fullName role')
      .populate('supplierId', 'name')
      .populate('orderId', 'orderNumber')
      .sort({ movementDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    StockMovement.countDocuments(filter),
  ]);

  return {
    movements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getIngredientHistory(actor, ingredientId, query = {}) {
  const ingredient = await getIngredientById(actor, ingredientId);
  const history = await listStockMovements(actor, {
    ...query,
    restaurantId: ingredient.restaurantId.toString(),
    ingredientId: ingredient._id.toString(),
  });
  return { ingredient, ...history };
}

export async function stockIn(actor, ingredientId, payload) {
  const ingredient = await getIngredientById(actor, ingredientId);
  const supplierId = await validateSupplierIfProvided(
    ingredient.restaurantId,
    payload.supplierId
  );

  const sourceUnit = payload.unit || ingredient.unit;
  const qtyInStockUnit = convertQuantity(payload.quantity, sourceUnit, ingredient.unit);

  const result = await applyAtomicIngredientDelta({
    restaurantId: ingredient.restaurantId,
    ingredientId: ingredient._id,
    deltaInStockUnit: qtyInStockUnit,
    movementType: 'STOCK_IN',
    displayQuantity: payload.quantity,
    displayUnit: sourceUnit,
    unitPrice: payload.purchasePrice,
    supplierId,
    invoiceNumber: payload.invoiceNumber || '',
    reason: payload.reason || 'Manual stock in',
    notes: payload.notes || '',
    movementDate: payload.purchaseDate || new Date(),
    performedBy: actor._id,
  });

  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    action: 'STOCK_IN',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Stock In: +${payload.quantity} ${sourceUnit} for '${ingredient.name}'.`,
  });

  return result;
}

export async function stockOut(actor, ingredientId, payload) {
  const ingredient = await getIngredientById(actor, ingredientId);
  const sourceUnit = payload.unit || ingredient.unit;
  const qtyInStockUnit = convertQuantity(payload.quantity, sourceUnit, ingredient.unit);

  const result = await applyAtomicIngredientDelta({
    restaurantId: ingredient.restaurantId,
    ingredientId: ingredient._id,
    deltaInStockUnit: -qtyInStockUnit,
    allowZeroFloor: false,
    movementType: 'STOCK_OUT',
    displayQuantity: payload.quantity,
    displayUnit: sourceUnit,
    reason: payload.reason,
    notes: payload.notes || '',
    movementDate: payload.movementDate || new Date(),
    performedBy: actor._id,
  });

  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    action: 'STOCK_OUT',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Stock Out: -${payload.quantity} ${sourceUnit} of '${ingredient.name}' (${payload.reason}).`,
  });

  return result;
}

export async function adjustStock(actor, ingredientId, payload) {
  const ingredient = await getIngredientById(actor, ingredientId);

  const result = await applyAtomicIngredientDelta({
    restaurantId: ingredient.restaurantId,
    ingredientId: ingredient._id,
    setToQuantity: payload.newQuantity,
    movementType: 'ADJUSTMENT',
    reason: payload.reason,
    notes: payload.notes || '',
    performedBy: actor._id,
  });

  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    action: 'STOCK_ADJUSTMENT',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Adjusted '${ingredient.name}' from ${result.movement.previousQuantity} to ${result.movement.newQuantity} ${ingredient.unit} (${payload.reason}).`,
  });

  return result;
}

export async function recordWastage(actor, ingredientId, payload) {
  const ingredient = await getIngredientById(actor, ingredientId);
  let responsibleUserId = actor._id;

  if (payload.responsibleEmployeeId) {
    if (!mongoose.Types.ObjectId.isValid(payload.responsibleEmployeeId)) {
      throw new AppError('Invalid responsible employee ID.', 400);
    }
    const emp = await User.findOne({
      _id: payload.responsibleEmployeeId,
      restaurantId: ingredient.restaurantId,
    });
    if (!emp) {
      throw new AppError('Responsible employee does not belong to this restaurant.', 400);
    }
    responsibleUserId = emp._id;
  }

  const sourceUnit = payload.unit || ingredient.unit;
  const qtyInStockUnit = convertQuantity(payload.quantity, sourceUnit, ingredient.unit);

  const result = await applyAtomicIngredientDelta({
    restaurantId: ingredient.restaurantId,
    ingredientId: ingredient._id,
    deltaInStockUnit: -qtyInStockUnit,
    allowZeroFloor: false,
    movementType: 'WASTAGE',
    displayQuantity: payload.quantity,
    displayUnit: sourceUnit,
    reason: payload.reason,
    notes: payload.notes || '',
    movementDate: payload.wastageDate || new Date(),
    performedBy: responsibleUserId,
  });

  await recordActivity({
    restaurantId: ingredient.restaurantId,
    actor,
    targetEmployeeId: responsibleUserId,
    action: 'WASTAGE_RECORDED',
    entityType: 'ingredient',
    entityId: ingredient._id,
    summary: `Recorded wastage of ${payload.quantity} ${sourceUnit} for '${ingredient.name}' (${payload.reason}).`,
  });

  return result;
}
