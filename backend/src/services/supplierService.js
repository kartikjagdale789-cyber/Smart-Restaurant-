import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Ingredient } from '../models/Ingredient.js';
import { Purchase } from '../models/Purchase.js';
import { Supplier } from '../models/Supplier.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';
import { convertQuantity, roundQty } from '../utils/unitConverter.js';
import { recordActivity } from './activityLogService.js';
import { applyAtomicIngredientDelta } from './inventoryService.js';

function generatePurchaseNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PUR-${y}${m}${d}-${rand}`;
}

async function validateIngredientIds(restaurantId, ids = []) {
  if (!ids || ids.length === 0) return [];
  const uniqueIds = [...new Set(ids)];
  for (const id of uniqueIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid ingredient ID in suppliedIngredientIds.', 400);
    }
  }
  const found = await Ingredient.find({ _id: { $in: uniqueIds }, restaurantId }).select('_id');
  if (found.length !== uniqueIds.length) {
    throw new AppError('All linked ingredients must belong to your restaurant inventory.', 400);
  }
  return found.map((f) => f._id);
}

export async function listSuppliers(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { name: regex },
      { contactPerson: regex },
      { phone: regex },
      { email: regex },
      { gstin: regex },
    ];
  }

  const [suppliers, allSuppliers, recentPurchases, totalPurchasesCount] = await Promise.all([
    Supplier.find(filter)
      .populate('suppliedIngredientIds', 'name unit stockStatus')
      .sort({ isActive: -1, name: 1 }),
    Supplier.find({ restaurantId }).select('isActive'),
    Purchase.find({ restaurantId })
      .populate('supplierId', 'name phone')
      .populate('createdBy', 'fullName role')
      .sort({ purchaseDate: -1, createdAt: -1 })
      .limit(10),
    Purchase.countDocuments({ restaurantId }),
  ]);

  return {
    suppliers,
    summary: {
      totalSuppliers: allSuppliers.length,
      activeSuppliers: allSuppliers.filter((s) => s.isActive).length,
      inactiveSuppliers: allSuppliers.filter((s) => !s.isActive).length,
      totalPurchases: totalPurchasesCount,
    },
    recentPurchases,
  };
}

export async function getSupplierById(actor, supplierId) {
  if (!mongoose.Types.ObjectId.isValid(supplierId)) {
    throw new AppError('Invalid supplier ID.', 400);
  }
  const supplier = await Supplier.findById(supplierId).populate(
    'suppliedIngredientIds',
    'name unit availableQuantity minStockLevel stockStatus'
  );
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }
  assertSameTenant(actor, supplier.restaurantId);
  return supplier;
}

export async function createSupplier(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const nameLower = payload.name.trim().toLowerCase();
  const duplicate = await Supplier.findOne({ restaurantId, nameLower });
  if (duplicate) {
    throw new AppError(`Supplier '${payload.name}' already exists.`, 409);
  }

  const suppliedIngredientIds = await validateIngredientIds(
    restaurantId,
    payload.suppliedIngredientIds
  );

  const supplier = await Supplier.create({
    restaurantId,
    name: payload.name,
    contactPerson: payload.contactPerson || '',
    phone: payload.phone,
    email: payload.email || '',
    address: payload.address || '',
    gstin: payload.gstin || '',
    suppliedIngredientIds,
    notes: payload.notes || '',
    isActive: payload.isActive ?? true,
  });

  await recordActivity({
    restaurantId,
    actor,
    action: 'SUPPLIER_CREATED',
    entityType: 'supplier',
    entityId: supplier._id,
    summary: `Added supplier '${supplier.name}'.`,
  });

  return supplier.populate('suppliedIngredientIds', 'name unit stockStatus');
}

export async function updateSupplier(actor, supplierId, payload) {
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }
  assertSameTenant(actor, supplier.restaurantId);

  if (payload.name && payload.name.trim().toLowerCase() !== supplier.name.toLowerCase()) {
    const dup = await Supplier.findOne({
      restaurantId: supplier.restaurantId,
      _id: { $ne: supplier._id },
      nameLower: payload.name.trim().toLowerCase(),
    });
    if (dup) {
      throw new AppError(`Supplier '${payload.name}' already exists.`, 409);
    }
  }

  if (payload.suppliedIngredientIds !== undefined) {
    supplier.suppliedIngredientIds = await validateIngredientIds(
      supplier.restaurantId,
      payload.suppliedIngredientIds
    );
  }

  const { restaurantId: _r, suppliedIngredientIds: _si, ...rest } = payload;
  Object.assign(supplier, rest);
  await supplier.save();

  await recordActivity({
    restaurantId: supplier.restaurantId,
    actor,
    action: 'SUPPLIER_UPDATED',
    entityType: 'supplier',
    entityId: supplier._id,
    summary: `Updated supplier '${supplier.name}'.`,
  });

  return supplier.populate('suppliedIngredientIds', 'name unit stockStatus');
}

export async function toggleSupplierStatus(actor, supplierId, isActive) {
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }
  assertSameTenant(actor, supplier.restaurantId);
  supplier.isActive = Boolean(isActive);
  await supplier.save();

  await recordActivity({
    restaurantId: supplier.restaurantId,
    actor,
    action: supplier.isActive ? 'SUPPLIER_ACTIVATED' : 'SUPPLIER_DEACTIVATED',
    entityType: 'supplier',
    entityId: supplier._id,
    summary: `${supplier.isActive ? 'Activated' : 'Deactivated'} supplier '${supplier.name}'.`,
  });

  return supplier.populate('suppliedIngredientIds', 'name unit stockStatus');
}

export async function deleteSupplier(actor, supplierId) {
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }
  assertSameTenant(actor, supplier.restaurantId);

  const [purchaseCount, ingredientCount] = await Promise.all([
    Purchase.countDocuments({ restaurantId: supplier.restaurantId, supplierId: supplier._id }),
    Ingredient.countDocuments({ restaurantId: supplier.restaurantId, supplierId: supplier._id }),
  ]);

  if (purchaseCount > 0 || ingredientCount > 0) {
    throw new AppError(
      'Cannot delete supplier with existing purchases or linked ingredients. Deactivate the supplier instead to preserve history.',
      400
    );
  }

  await supplier.deleteOne();
  return { deletedId: supplierId };
}

export async function getSupplierPurchases(actor, supplierId) {
  const supplier = await getSupplierById(actor, supplierId);
  const purchases = await Purchase.find({
    restaurantId: supplier.restaurantId,
    supplierId: supplier._id,
  })
    .populate('createdBy', 'fullName role')
    .sort({ purchaseDate: -1, createdAt: -1 });

  return { supplier, purchases };
}

export async function listPurchases(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));

  const filter = { restaurantId };
  if (query.supplierId && mongoose.Types.ObjectId.isValid(query.supplierId)) {
    filter.supplierId = query.supplierId;
  }
  if (query.from || query.to) {
    filter.purchaseDate = {};
    if (query.from) filter.purchaseDate.$gte = new Date(query.from);
    if (query.to) {
      const end = new Date(query.to);
      end.setHours(23, 59, 59, 999);
      filter.purchaseDate.$lte = end;
    }
  }

  const [purchases, total] = await Promise.all([
    Purchase.find(filter)
      .populate('supplierId', 'name contactPerson phone')
      .populate('createdBy', 'fullName role')
      .sort({ purchaseDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Purchase.countDocuments(filter),
  ]);

  return {
    purchases,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPurchaseById(actor, purchaseId) {
  if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
    throw new AppError('Invalid purchase ID.', 400);
  }
  const purchase = await Purchase.findById(purchaseId)
    .populate('supplierId', 'name contactPerson phone email gstin')
    .populate('createdBy', 'fullName role');
  if (!purchase) {
    throw new AppError('Purchase record not found.', 404);
  }
  assertSameTenant(actor, purchase.restaurantId);
  return purchase;
}

/**
 * Records a supplier purchase idempotently and updates inventory stock + movement history atomically.
 */
export async function createPurchase(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);

  if (payload.idempotencyKey) {
    const existing = await Purchase.findOne({
      restaurantId,
      idempotencyKey: payload.idempotencyKey,
    })
      .populate('supplierId', 'name phone')
      .populate('createdBy', 'fullName role');
    if (existing) {
      return { purchase: existing, idempotentReplay: true };
    }
  }

  if (!mongoose.Types.ObjectId.isValid(payload.supplierId)) {
    throw new AppError('Invalid supplier ID.', 400);
  }
  const supplier = await Supplier.findOne({ _id: payload.supplierId, restaurantId });
  if (!supplier) {
    throw new AppError('Supplier not found in your restaurant.', 404);
  }
  if (!supplier.isActive) {
    throw new AppError('Cannot record a purchase for an inactive supplier.', 400);
  }

  if (payload.invoiceNumber?.trim()) {
    const dupInvoice = await Purchase.findOne({
      restaurantId,
      supplierId: supplier._id,
      invoiceNumber: payload.invoiceNumber.trim(),
    });
    if (dupInvoice) {
      throw new AppError(
        `Duplicate purchase blocked: invoice '${payload.invoiceNumber.trim()}' has already been recorded for '${supplier.name}'.`,
        409
      );
    }
  }

  const normalizedItems = [];
  let totalAmount = 0;

  for (const row of payload.items) {
    if (!mongoose.Types.ObjectId.isValid(row.ingredientId)) {
      throw new AppError('Invalid ingredient ID in purchase items.', 400);
    }
    const ingredient = await Ingredient.findOne({ _id: row.ingredientId, restaurantId });
    if (!ingredient) {
      throw new AppError('All purchased ingredients must belong to your restaurant inventory.', 400);
    }

    const purchaseUnit = row.unit || ingredient.unit;
    const stockQuantityAdded = convertQuantity(row.quantity, purchaseUnit, ingredient.unit);
    const unitPrice = Number(row.unitPrice || 0);
    const lineTotal = roundQty(Number(row.quantity) * unitPrice, 2);
    totalAmount = roundQty(totalAmount + lineTotal, 2);

    normalizedItems.push({
      ingredient,
      ingredientId: ingredient._id,
      ingredientName: ingredient.name,
      quantity: roundQty(row.quantity, 4),
      unit: purchaseUnit,
      stockQuantityAdded,
      stockUnit: ingredient.unit,
      unitPrice,
      lineTotal,
    });
  }

  const purchaseDocPayload = {
    restaurantId,
    purchaseNumber: generatePurchaseNumber(),
    supplierId: supplier._id,
    items: normalizedItems.map(({ ingredient: _ing, ...rest }) => rest),
    totalAmount,
    purchaseDate: payload.purchaseDate ? new Date(payload.purchaseDate) : new Date(),
    invoiceNumber: payload.invoiceNumber?.trim() || '',
    notes: payload.notes || '',
    createdBy: actor._id,
  };
  if (payload.idempotencyKey) {
    purchaseDocPayload.idempotencyKey = payload.idempotencyKey;
  }

  let purchase;
  try {
    purchase = await Purchase.create(purchaseDocPayload);
  } catch (err) {
    if (err.code === 11000 && payload.idempotencyKey) {
      const winner = await Purchase.findOne({
        restaurantId,
        idempotencyKey: payload.idempotencyKey,
      })
        .populate('supplierId', 'name phone')
        .populate('createdBy', 'fullName role');
      if (winner) {
        return { purchase: winner, idempotentReplay: true };
      }
    }
    throw err;
  }

  for (const row of normalizedItems) {
    // Convert unit price into stock-unit cost if purchased in compatible sub-unit
    const unitRatio = row.stockQuantityAdded > 0 ? row.quantity / row.stockQuantityAdded : 1;
    const pricePerStockUnit = roundQty(row.unitPrice * unitRatio, 2);

    await applyAtomicIngredientDelta({
      restaurantId,
      ingredientId: row.ingredientId,
      deltaInStockUnit: row.stockQuantityAdded,
      movementType: 'PURCHASE_IN',
      displayQuantity: row.quantity,
      displayUnit: row.unit,
      unitPrice: pricePerStockUnit,
      supplierId: supplier._id,
      purchaseId: purchase._id,
      invoiceNumber: purchase.invoiceNumber,
      reason: `Purchase ${purchase.purchaseNumber} from ${supplier.name}`,
      notes: purchase.notes,
      movementDate: purchase.purchaseDate,
      performedBy: actor._id,
    });
  }

  await Supplier.findByIdAndUpdate(supplier._id, {
    $addToSet: {
      suppliedIngredientIds: { $each: normalizedItems.map((i) => i.ingredientId) },
    },
  });

  await recordActivity({
    restaurantId,
    actor,
    action: 'PURCHASE_RECORDED',
    entityType: 'purchase',
    entityId: purchase._id,
    summary: `Recorded purchase ${purchase.purchaseNumber} from '${supplier.name}' (${normalizedItems.length} item(s)).`,
  });

  const populated = await Purchase.findById(purchase._id)
    .populate('supplierId', 'name phone')
    .populate('createdBy', 'fullName role');

  return { purchase: populated, idempotentReplay: false };
}
