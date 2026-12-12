import { Ingredient } from '../models/Ingredient.js';
import { Recipe } from '../models/Recipe.js';
import { Restaurant } from '../models/Restaurant.js';
import { StockConsumption } from '../models/StockConsumption.js';
import { emitStaffEvent } from '../sockets/realtimeEvents.js';
import { AppError } from '../utils/AppError.js';
import { convertQuantity, roundQty } from '../utils/unitConverter.js';
import { applyAtomicIngredientDelta } from './inventoryService.js';
import { createNotification } from './notificationService.js';

/**
 * Automatically and idempotently deducts inventory ingredients for a confirmed order
 * based on configured dish recipes. Handles multi-dish aggregation, missing-recipe
 * management warnings, insufficient-stock policy enforcement, and concurrent races.
 */
export async function deductStockForOrder({
  restaurantId,
  order,
  actor = null,
  triggerEvent = 'ORDER_CONFIRMED',
}) {
  if (!order?._id || !restaurantId) return null;

  // Idempotent guard: never deduct the same order twice
  const existingConsumption = await StockConsumption.findOne({
    restaurantId,
    orderId: order._id,
  });
  if (existingConsumption) {
    return {
      alreadyProcessed: true,
      consumption: existingConsumption,
      warnings: [],
      shortages: existingConsumption.shortageAlerts || [],
    };
  }

  const [restaurant, recipes] = await Promise.all([
    Restaurant.findById(restaurantId).select('settings name'),
    Recipe.find({
      restaurantId,
      menuItemId: { $in: order.items.map((item) => item.menuItemId) },
      isActive: true,
    }),
  ]);

  const policy = restaurant?.settings?.insufficientStockPolicy || 'block';
  const recipeByMenuId = new Map(recipes.map((r) => [r.menuItemId.toString(), r]));

  const missingRecipeMap = new Map();
  const requiredByIngredientId = new Map();

  for (const item of order.items) {
    const mId = item.menuItemId.toString();
    const recipe = recipeByMenuId.get(mId);
    if (!recipe) {
      if (!missingRecipeMap.has(mId)) {
        missingRecipeMap.set(mId, { menuItemId: item.menuItemId, name: item.name });
      }
      continue;
    }

    const orderedQty = Number(item.quantity || 1);
    for (const rIng of recipe.ingredients) {
      const ingId = rIng.ingredientId.toString();
      const neededInRecipeUnit = roundQty(Number(rIng.quantity) * orderedQty, 4);
      if (!requiredByIngredientId.has(ingId)) {
        requiredByIngredientId.set(ingId, {
          ingredientId: rIng.ingredientId,
          chunks: [],
        });
      }
      requiredByIngredientId.get(ingId).chunks.push({
        quantity: neededInRecipeUnit,
        unit: rIng.unit,
      });
    }
  }

  const missingRecipeMenuItems = [...missingRecipeMap.values()];
  const warnings = [];

  if (missingRecipeMenuItems.length > 0) {
    const names = missingRecipeMenuItems.map((m) => m.name).join(', ');
    warnings.push(`No active recipe configured for: ${names}. Inventory was not deducted for those dish(es).`);
    await createNotification({
      restaurantId,
      recipientRole: 'manager',
      type: 'missing_recipe_warning',
      title: `Missing Recipe Warning (${order.orderNumber})`,
      message: `Dish(es) without configured recipes: ${names}.`,
      relatedOrderId: order._id,
    });
  }

  // If no ordered dish has a recipe, record an idempotent NO_RECIPES consumption entry cleanly
  if (requiredByIngredientId.size === 0) {
    const consumption = await StockConsumption.findOneAndUpdate(
      { restaurantId, orderId: order._id },
      {
        $setOnInsert: {
          restaurantId,
          orderId: order._id,
          orderNumber: order.orderNumber,
          status: 'NO_RECIPES',
          triggerEvent,
          deductedIngredients: [],
          missingRecipeMenuItems,
          shortageAlerts: [],
          consumedBy: actor?._id || null,
          consumedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    return {
      alreadyProcessed: false,
      consumption,
      warnings,
      shortages: [],
    };
  }

  // Load current ingredient docs to compute unit conversion & validate availability upfront
  const ingredientDocs = await Ingredient.find({
    restaurantId,
    _id: { $in: [...requiredByIngredientId.keys()] },
  });
  const ingredientById = new Map(ingredientDocs.map((ing) => [ing._id.toString(), ing]));

  const aggregatedDeductions = [];
  const preCheckShortages = [];

  for (const [ingId, req] of requiredByIngredientId.entries()) {
    const ingredient = ingredientById.get(ingId);
    if (!ingredient) {
      throw new AppError('Referenced recipe ingredient no longer exists in inventory.', 400);
    }

    let totalRequiredInStockUnit = 0;
    for (const chunk of req.chunks) {
      totalRequiredInStockUnit = roundQty(
        totalRequiredInStockUnit + convertQuantity(chunk.quantity, chunk.unit, ingredient.unit),
        4
      );
    }

    if (ingredient.availableQuantity < totalRequiredInStockUnit) {
      preCheckShortages.push({
        ingredientId: ingredient._id,
        ingredientName: ingredient.name,
        requiredQty: totalRequiredInStockUnit,
        availableQty: ingredient.availableQuantity,
        unit: ingredient.unit,
      });
    }

    aggregatedDeductions.push({
      ingredient,
      requiredQtyInStockUnit: totalRequiredInStockUnit,
    });
  }

  if (preCheckShortages.length > 0 && policy === 'block') {
    const summaryText = preCheckShortages
      .map(
        (s) =>
          `${s.ingredientName} (need ${s.requiredQty} ${s.unit}, have ${s.availableQty} ${s.unit})`
      )
      .join('; ');

    await createNotification({
      restaurantId,
      recipientRole: 'staff',
      type: 'insufficient_stock_alert',
      title: `Insufficient Stock (${order.orderNumber})`,
      message: `Cannot confirm order due to shortage: ${summaryText}`,
      relatedOrderId: order._id,
    });
    emitStaffEvent(restaurantId, 'inventory:alert', {
      orderNumber: order.orderNumber,
      shortages: preCheckShortages,
    });

    throw new AppError(
      `Insufficient ingredient stock to confirm order ${order.orderNumber}: ${summaryText}`,
      409
    );
  }

  // Acquire idempotent lock on StockConsumption before mutating stock
  let consumptionLock;
  try {
    consumptionLock = await StockConsumption.create({
      restaurantId,
      orderId: order._id,
      orderNumber: order.orderNumber,
      status: 'CONSUMED',
      triggerEvent,
      deductedIngredients: [],
      missingRecipeMenuItems,
      shortageAlerts: [],
      consumedBy: actor?._id || null,
      consumedAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      const winner = await StockConsumption.findOne({ restaurantId, orderId: order._id });
      return {
        alreadyProcessed: true,
        consumption: winner,
        warnings: [],
        shortages: winner?.shortageAlerts || [],
      };
    }
    throw err;
  }

  const completedMutations = [];
  const deductedIngredients = [];
  const runtimeShortages = [];

  try {
    for (const entry of aggregatedDeductions) {
      const { ingredient, requiredQtyInStockUnit } = entry;
      const { movement } = await applyAtomicIngredientDelta({
        restaurantId,
        ingredientId: ingredient._id,
        deltaInStockUnit: -requiredQtyInStockUnit,
        allowZeroFloor: policy === 'allow_shortage',
        movementType: 'ORDER_DEDUCTION',
        displayQuantity: Math.abs(requiredQtyInStockUnit),
        displayUnit: ingredient.unit,
        orderId: order._id,
        reason: `Automatic deduction for order ${order.orderNumber}`,
        performedBy: actor?._id || null,
        emitAlerts: true,
      });

      const actualDeducted = Math.abs(movement.quantityChange);
      const shortageQty = Math.max(0, roundQty(requiredQtyInStockUnit - actualDeducted, 4));
      completedMutations.push({ ingredient, deductedAmount: actualDeducted });

      deductedIngredients.push({
        ingredientId: ingredient._id,
        ingredientName: ingredient.name,
        deductedQuantity: actualDeducted,
        shortageQuantity: shortageQty,
        stockUnit: ingredient.unit,
      });

      if (shortageQty > 0) {
        runtimeShortages.push({
          ingredientId: ingredient._id,
          ingredientName: ingredient.name,
          requiredQty: requiredQtyInStockUnit,
          availableQty: actualDeducted,
          unit: ingredient.unit,
        });
      }
    }
  } catch (err) {
    // Compensating rollback of already-deducted ingredients if a concurrent race exhausted stock
    for (const done of completedMutations) {
      if (done.deductedAmount > 0) {
        await applyAtomicIngredientDelta({
          restaurantId,
          ingredientId: done.ingredient._id,
          deltaInStockUnit: done.deductedAmount,
          movementType: 'CANCELLATION_REVERSAL',
          orderId: order._id,
          reason: `Rollback after failed deduction for order ${order.orderNumber}`,
          performedBy: actor?._id || null,
          emitAlerts: false,
        }).catch(() => {});
      }
    }
    await StockConsumption.deleteOne({ _id: consumptionLock._id }).catch(() => {});
    throw err;
  }

  if (runtimeShortages.length > 0) {
    const shortageSummary = runtimeShortages
      .map((s) => `${s.ingredientName} (needed ${s.requiredQty}, deducted ${s.availableQty} ${s.unit})`)
      .join('; ');
    warnings.push(`Partial shortage encountered: ${shortageSummary}`);
    await createNotification({
      restaurantId,
      recipientRole: 'staff',
      type: 'insufficient_stock_alert',
      title: `Stock Shortage Warning (${order.orderNumber})`,
      message: shortageSummary,
      relatedOrderId: order._id,
    });
  }

  consumptionLock.deductedIngredients = deductedIngredients;
  consumptionLock.shortageAlerts = runtimeShortages;
  consumptionLock.status = runtimeShortages.length > 0 ? 'PARTIAL_SHORTAGE' : 'CONSUMED';
  await consumptionLock.save();

  return {
    alreadyProcessed: false,
    consumption: consumptionLock,
    warnings,
    shortages: runtimeShortages,
  };
}

/**
 * Atomically & idempotently reverses stock previously deducted for an order upon cancellation.
 */
export async function reverseStockForOrder({
  restaurantId,
  order,
  actor = null,
  reason = 'Order cancelled',
}) {
  if (!order?._id || !restaurantId) return null;

  const consumption = await StockConsumption.findOneAndUpdate(
    {
      restaurantId,
      orderId: order._id,
      status: { $in: ['CONSUMED', 'PARTIAL_SHORTAGE'] },
    },
    {
      $set: {
        status: 'REVERSED',
        reversedBy: actor?._id || null,
        reversedAt: new Date(),
        reversalReason: reason,
      },
    },
    { new: true }
  );

  if (!consumption) {
    return null;
  }

  for (const item of consumption.deductedIngredients || []) {
    if (item.deductedQuantity > 0) {
      await applyAtomicIngredientDelta({
        restaurantId,
        ingredientId: item.ingredientId,
        deltaInStockUnit: item.deductedQuantity,
        movementType: 'CANCELLATION_REVERSAL',
        displayQuantity: item.deductedQuantity,
        displayUnit: item.stockUnit,
        orderId: order._id,
        reason: `Stock reversal (${order.orderNumber}): ${reason}`,
        performedBy: actor?._id || null,
        emitAlerts: true,
      });
    }
  }

  return consumption;
}
