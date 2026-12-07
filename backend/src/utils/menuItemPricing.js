import mongoose from 'mongoose';
import { MenuItem } from '../models/MenuItem.js';
import { AppError } from './AppError.js';
import { round2 } from './billingCalculator.js';

/**
 * Validates and resolves cart/POS items strictly against MongoDB MenuItem & Category records.
 */
export async function resolveMenuItemsFromDb(restaurantId, cartItems = []) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return { validatedItems: [], subtotal: 0 };
  }

  const itemIds = [...new Set(cartItems.map((i) => i.menuItemId))];
  for (const id of itemIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('One or more menu item IDs are invalid.', 400);
    }
  }

  const dbItems = await MenuItem.find({
    _id: { $in: itemIds },
    restaurantId,
  }).populate('categoryId', 'isActive');

  const itemMap = new Map(dbItems.map((doc) => [doc._id.toString(), doc]));
  const now = new Date();
  const validatedItems = [];
  let subtotal = 0;

  for (const cartEntry of cartItems) {
    const dbItem = itemMap.get(String(cartEntry.menuItemId));
    if (!dbItem) {
      throw new AppError('One or more selected dishes do not exist in this restaurant.', 400);
    }
    if (!dbItem.categoryId || !dbItem.categoryId.isActive) {
      throw new AppError(`'${dbItem.name}' belongs to an inactive category.`, 400);
    }
    if (!dbItem.isCurrentlyOrderable(now)) {
      throw new AppError(`'${dbItem.name}' is currently unavailable and cannot be ordered.`, 400);
    }

    let portionName = 'Regular';
    let baseUnitPrice =
      dbItem.discountedPrice !== null && dbItem.discountedPrice !== undefined
        ? dbItem.discountedPrice
        : dbItem.price;

    if (dbItem.portionSizes && dbItem.portionSizes.length > 0) {
      let matchedPortion = null;
      if (cartEntry.portionName) {
        matchedPortion = dbItem.portionSizes.find(
          (p) => p.name.toLowerCase() === cartEntry.portionName.toLowerCase()
        );
        if (!matchedPortion) {
          throw new AppError(
            `Invalid portion size '${cartEntry.portionName}' for '${dbItem.name}'.`,
            400
          );
        }
      } else {
        matchedPortion =
          dbItem.portionSizes.find((p) => p.isDefault) || dbItem.portionSizes[0];
      }
      portionName = matchedPortion.name;
      baseUnitPrice = matchedPortion.price;
    }

    const validatedCustomizations = [];
    let customizationAddOnTotal = 0;
    const incomingGroupMap = new Map(
      (cartEntry.customizations || []).map((c) => [
        c.groupName.toLowerCase(),
        c.selectedLabels || [],
      ])
    );

    for (const group of dbItem.customizationGroups || []) {
      const selectedLabels = incomingGroupMap.get(group.name.toLowerCase()) || [];
      const uniqueSelected = [...new Set(selectedLabels)];

      if (group.required && uniqueSelected.length < Math.max(1, group.minSelections || 1)) {
        throw new AppError(
          `Please select at least ${Math.max(1, group.minSelections || 1)} option(s) for '${group.name}' on '${dbItem.name}'.`,
          400
        );
      }
      if (
        group.minSelections > 0 &&
        uniqueSelected.length > 0 &&
        uniqueSelected.length < group.minSelections
      ) {
        throw new AppError(
          `Select at least ${group.minSelections} option(s) for '${group.name}'.`,
          400
        );
      }
      if (uniqueSelected.length > group.maxSelections) {
        throw new AppError(
          `You can select at most ${group.maxSelections} option(s) for '${group.name}'.`,
          400
        );
      }

      if (uniqueSelected.length > 0) {
        const resolvedOptions = [];
        for (const label of uniqueSelected) {
          const matchedOpt = group.options.find(
            (o) => o.label.toLowerCase() === label.toLowerCase()
          );
          if (!matchedOpt) {
            throw new AppError(
              `Invalid customization option '${label}' in '${group.name}'.`,
              400
            );
          }
          customizationAddOnTotal += matchedOpt.additionalPrice;
          resolvedOptions.push({
            label: matchedOpt.label,
            additionalPrice: matchedOpt.additionalPrice,
          });
        }
        validatedCustomizations.push({
          groupName: group.name,
          selectedOptions: resolvedOptions,
        });
      }
    }

    const quantity = Number(cartEntry.quantity);
    const unitPrice = round2(baseUnitPrice + customizationAddOnTotal);
    const lineTotal = round2(unitPrice * quantity);
    subtotal = round2(subtotal + lineTotal);

    validatedItems.push({
      menuItemId: dbItem._id,
      name: dbItem.name,
      image: dbItem.images?.[0] || '',
      foodType: dbItem.foodType,
      kitchenStationId: dbItem.kitchenStationId || 'Main Kitchen',
      portionName,
      baseUnitPrice: round2(baseUnitPrice),
      customizations: validatedCustomizations,
      spiceLevel: cartEntry.spiceLevel || dbItem.spiceLevel || '',
      preparationTime: dbItem.preparationTime || 15,
      specialInstructions: cartEntry.specialInstructions || '',
      quantity,
      unitPrice,
      lineTotal,
      prepStatus: 'queued',
    });
  }

  return { validatedItems, subtotal };
}
