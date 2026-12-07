import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import { Offer } from '../models/Offer.js';
import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { TableSession } from '../models/TableSession.js';
import { emitCustomerOrderEvent, emitStaffEvent } from '../sockets/realtimeEvents.js';
import { createNotification } from './notificationService.js';
import { AppError } from '../utils/AppError.js';
import { generateSecureToken, hashToken } from '../utils/cryptoTokens.js';

/**
 * Resolves and verifies a restaurant + table pair using the restaurant slug and hashed QR token.
 */
async function resolveQrContext(restaurantSlug, qrToken) {
  const restaurant = await Restaurant.findOne({
    slug: String(restaurantSlug || '').toLowerCase().trim(),
  });

  if (!restaurant || restaurant.status !== 'active') {
    throw new AppError('Restaurant is unavailable or QR link is invalid.', 404);
  }

  const tokenHash = hashToken(qrToken);
  const table = await RestaurantTable.findOne({
    restaurantId: restaurant._id,
    qrTokenHash: tokenHash,
    qrRevoked: false,
  });

  if (!table) {
    throw new AppError(
      'Invalid or expired table QR code. Please scan the latest QR code on your table.',
      403
    );
  }

  return { restaurant, table };
}

/**
 * Finds an active TableSession matching the incoming header token for the exact restaurant & table,
 * or creates a new session if requested (e.g. on initial QR scan).
 */
async function resolveOrCreateTableSession(
  restaurant,
  table,
  incomingSessionToken,
  { createIfMissing = true } = {}
) {
  if (incomingSessionToken) {
    const incomingHash = hashToken(incomingSessionToken);
    const existing = await TableSession.findOne({
      restaurantId: restaurant._id,
      tableId: table._id,
      sessionTokenHash: incomingHash,
      status: 'active',
    });
    if (existing) {
      return { session: existing, sessionToken: incomingSessionToken };
    }
    if (!createIfMissing) {
      throw new AppError(
        'Your table session is invalid or belongs to another table. Please rescan your table QR code.',
        403
      );
    }
  } else if (!createIfMissing) {
    throw new AppError(
      'Active table session header (x-table-session) is required.',
      403
    );
  }

  const rawSessionToken = generateSecureToken(24);
  const session = await TableSession.create({
    restaurantId: restaurant._id,
    tableId: table._id,
    sessionTokenHash: hashToken(rawSessionToken),
    status: 'active',
    startedAt: new Date(),
  });

  return { session, sessionToken: rawSessionToken };
}

async function resolveSessionStrictly(incomingSessionToken) {
  if (!incomingSessionToken) {
    throw new AppError('Table session token is required.', 401);
  }
  const session = await TableSession.findOne({
    sessionTokenHash: hashToken(incomingSessionToken),
    status: 'active',
  });
  if (!session) {
    throw new AppError('Table session is expired or invalid.', 403);
  }
  return session;
}

function roundCurrency(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${y}${m}${d}-${rand}`;
}

/**
 * Fetches digital menu, active categories, active offers, and establishes/resumes a TableSession.
 */
export async function getCustomerMenu(restaurantSlug, qrToken, incomingSessionToken = '') {
  const { restaurant, table } = await resolveQrContext(restaurantSlug, qrToken);
  const { session, sessionToken } = await resolveOrCreateTableSession(
    restaurant,
    table,
    incomingSessionToken,
    { createIfMissing: true }
  );

  const now = new Date();

  const [categories, rawItems, offers] = await Promise.all([
    Category.find({ restaurantId: restaurant._id, isActive: true }).sort({
      displayOrder: 1,
      createdAt: 1,
    }),
    MenuItem.find({
      restaurantId: restaurant._id,
      'availability.status': { $ne: 'disabled' },
    })
      .populate('categoryId', 'name isActive displayOrder')
      .sort({ isFeatured: -1, isBestseller: -1, name: 1 }),
    Offer.find({
      restaurantId: restaurant._id,
      isActive: true,
      startDate: { $lte: now },
      endDate: { $gte: now },
    }).sort({ createdAt: -1 }),
  ]);

  const activeCategoryIds = new Set(categories.map((c) => c._id.toString()));

  const items = rawItems
    .filter((item) => item.categoryId && activeCategoryIds.has(item.categoryId._id.toString()))
    .map((item) => ({
      ...item.toJSON(),
      isOrderableNow: item.isCurrentlyOrderable(now),
    }));

  return {
    restaurant: {
      _id: restaurant._id,
      name: restaurant.name,
      slug: restaurant.slug,
      logo: restaurant.logo,
      currency: restaurant.currency,
      city: restaurant.city,
      settings: {
        taxEnabled: restaurant.settings?.taxEnabled ?? true,
        defaultTaxRate: restaurant.settings?.defaultTaxRate ?? 5,
      },
    },
    table: {
      _id: table._id,
      tableNumber: table.tableNumber,
      seatingCapacity: table.seatingCapacity,
      section: table.section,
      status: table.status,
    },
    session: {
      _id: session._id,
      sessionToken,
      startedAt: session.startedAt,
    },
    categories,
    items,
    offers,
  };
}

/**
 * Evaluates and prices cart items exclusively from authoritative database records.
 */
async function evaluateCartPricing(restaurant, cartItems = [], requestedOfferId = null) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return {
      validatedItems: [],
      subtotal: 0,
      discount: 0,
      appliedOffers: [],
      taxRate: restaurant.settings?.taxEnabled ? restaurant.settings?.defaultTaxRate ?? 5 : 0,
      tax: 0,
      totalAmount: 0,
      availableOffers: [],
    };
  }

  const itemIds = [...new Set(cartItems.map((i) => i.menuItemId))];
  for (const id of itemIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Cart contains an invalid menu item ID.', 400);
    }
  }

  const dbItems = await MenuItem.find({
    _id: { $in: itemIds },
    restaurantId: restaurant._id,
  }).populate('categoryId', 'isActive');

  const itemMap = new Map(dbItems.map((doc) => [doc._id.toString(), doc]));
  const now = new Date();
  const validatedItems = [];
  let subtotal = 0;

  for (const cartEntry of cartItems) {
    const dbItem = itemMap.get(cartEntry.menuItemId);
    if (!dbItem) {
      throw new AppError('One or more selected dishes do not exist in this restaurant.', 400);
    }
    if (!dbItem.categoryId || !dbItem.categoryId.isActive) {
      throw new AppError(`'${dbItem.name}' belongs to an inactive category.`, 400);
    }
    if (!dbItem.isCurrentlyOrderable(now)) {
      throw new AppError(`'${dbItem.name}' is currently unavailable and cannot be ordered.`, 400);
    }

    // Resolve authoritative base price & portion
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

    // Resolve and validate customization groups against DB options
    const validatedCustomizations = [];
    let customizationAddOnTotal = 0;
    const incomingGroupMap = new Map(
      (cartEntry.customizations || []).map((c) => [c.groupName.toLowerCase(), c.selectedLabels || []])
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
      if (group.minSelections > 0 && uniqueSelected.length > 0 && uniqueSelected.length < group.minSelections) {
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
    const unitPrice = roundCurrency(baseUnitPrice + customizationAddOnTotal);
    const lineTotal = roundCurrency(unitPrice * quantity);
    subtotal = roundCurrency(subtotal + lineTotal);

    validatedItems.push({
      menuItemId: dbItem._id,
      name: dbItem.name,
      image: dbItem.images?.[0] || '',
      foodType: dbItem.foodType,
      kitchenStationId: dbItem.kitchenStationId || 'Main Kitchen',
      portionName,
      baseUnitPrice: roundCurrency(baseUnitPrice),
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

  // Evaluate active offers
  const activeOffers = await Offer.find({
    restaurantId: restaurant._id,
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now },
  });

  const computeOfferDiscount = (offer) => {
    if (subtotal < (offer.minimumOrderValue || 0)) return 0;

    const applicableSet = new Set((offer.applicableItems || []).map((id) => id.toString()));
    const eligibleItems =
      applicableSet.size === 0
        ? validatedItems
        : validatedItems.filter((item) => applicableSet.has(item.menuItemId.toString()));

    const eligibleSubtotal = eligibleItems.reduce((sum, item) => sum + item.lineTotal, 0);
    if (eligibleSubtotal <= 0) return 0;

    if (offer.offerType === 'percentage') {
      return roundCurrency((eligibleSubtotal * offer.discountValue) / 100);
    }
    if (offer.offerType === 'fixed') {
      return roundCurrency(Math.min(offer.discountValue, eligibleSubtotal));
    }
    if (offer.offerType === 'combo') {
      const buyQty = offer.comboConfig?.buyQuantity || 2;
      const totalEligibleQty = eligibleItems.reduce((sum, i) => sum + i.quantity, 0);
      if (totalEligibleQty < buyQty) return 0;
      const bundleCount = Math.floor(totalEligibleQty / buyQty);
      return roundCurrency(Math.min(offer.discountValue * bundleCount, eligibleSubtotal));
    }
    return 0;
  };

  const eligibleOffersWithSavings = activeOffers
    .map((offer) => ({
      offer,
      savings: computeOfferDiscount(offer),
    }))
    .filter((entry) => entry.savings > 0);

  let chosenEntry = null;
  if (requestedOfferId) {
    if (!mongoose.Types.ObjectId.isValid(requestedOfferId)) {
      throw new AppError('Invalid offer ID.', 400);
    }
    const target = activeOffers.find((o) => o._id.toString() === requestedOfferId);
    if (!target) {
      throw new AppError('Selected offer is invalid or has expired.', 400);
    }
    const savings = computeOfferDiscount(target);
    if (savings <= 0) {
      throw new AppError(
        `Offer '${target.title}' requirements (minimum order or eligible dishes) are not met.`,
        400
      );
    }
    chosenEntry = { offer: target, savings };
  } else if (eligibleOffersWithSavings.length > 0) {
    eligibleOffersWithSavings.sort((a, b) => b.savings - a.savings);
    chosenEntry = eligibleOffersWithSavings[0];
  }

  const discount = chosenEntry ? chosenEntry.savings : 0;
  const appliedOffers = chosenEntry
    ? [
        {
          offerId: chosenEntry.offer._id,
          title: chosenEntry.offer.title,
          offerType: chosenEntry.offer.offerType,
          discountAmount: chosenEntry.savings,
        },
      ]
    : [];

  const taxableBase = Math.max(0, roundCurrency(subtotal - discount));
  const taxRate = restaurant.settings?.taxEnabled
    ? Number(restaurant.settings?.defaultTaxRate ?? 5)
    : 0;
  const tax = roundCurrency((taxableBase * taxRate) / 100);
  const totalAmount = roundCurrency(taxableBase + tax);

  return {
    validatedItems,
    subtotal,
    discount,
    appliedOffers,
    taxRate,
    tax,
    totalAmount,
    availableOffers: eligibleOffersWithSavings.map((e) => ({
      _id: e.offer._id,
      title: e.offer.title,
      offerType: e.offer.offerType,
      savings: e.savings,
    })),
  };
}

export async function validateCustomerCart(payload, incomingSessionToken = '') {
  const { restaurant, table } = await resolveQrContext(payload.restaurantSlug, payload.qrToken);
  if (incomingSessionToken) {
    await resolveOrCreateTableSession(restaurant, table, incomingSessionToken, {
      createIfMissing: false,
    });
  }
  const pricing = await evaluateCartPricing(restaurant, payload.items, payload.offerId);
  return {
    restaurantId: restaurant._id,
    tableId: table._id,
    tableNumber: table.tableNumber,
    currency: restaurant.currency,
    ...pricing,
  };
}

export async function placeCustomerOrder(payload, incomingSessionToken = '') {
  const { restaurant, table } = await resolveQrContext(payload.restaurantSlug, payload.qrToken);
  const { session } = await resolveOrCreateTableSession(
    restaurant,
    table,
    incomingSessionToken,
    { createIfMissing: false }
  );

  // Idempotency / duplicate submission protection
  if (payload.idempotencyKey) {
    const existingOrder = await Order.findOne({
      tableSessionId: session._id,
      idempotencyKey: payload.idempotencyKey,
    });
    if (existingOrder) {
      return existingOrder;
    }
  }

  const pricing = await evaluateCartPricing(restaurant, payload.items, payload.offerId);

  if (pricing.validatedItems.length === 0) {
    throw new AppError('Order must contain at least one valid item.', 400);
  }

  const orderPayload = {
    restaurantId: restaurant._id,
    tableId: table._id,
    tableNumber: table.tableNumber,
    tableSessionId: session._id,
    orderNumber: generateOrderNumber(),
    customerName: payload.customerName || '',
    items: pricing.validatedItems,
    appliedOffers: pricing.appliedOffers,
    subtotal: pricing.subtotal,
    discount: pricing.discount,
    taxRate: pricing.taxRate,
    tax: pricing.tax,
    totalAmount: pricing.totalAmount,
    orderStatus: 'pending_verification',
    staffApprovalStatus: 'pending',
    kitchenStatus: 'not_sent',
    paymentStatus: 'unpaid',
    specialInstructions: payload.specialInstructions || '',
  };
  if (payload.idempotencyKey) {
    orderPayload.idempotencyKey = payload.idempotencyKey;
  }

  const order = await Order.create(orderPayload);

  // Atomically mark table as occupied if it was available or reserved
  await RestaurantTable.findOneAndUpdate(
    { _id: table._id, status: { $in: ['available', 'reserved'] } },
    { $set: { status: 'occupied' } }
  );

  await createNotification({
    restaurantId: restaurant._id,
    recipientRole: 'staff',
    type: 'new_qr_order',
    title: `New Order ${order.orderNumber} (Table ${order.tableNumber})`,
    message: `${order.items.length} item(s) awaiting staff verification.`,
    relatedOrderId: order._id,
  });

  emitStaffEvent(restaurant._id, 'staff:new-order', { order });
  emitCustomerOrderEvent(order, 'order:placed');

  return order;
}

export async function getCustomerOrder(orderId, incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const order = await Order.findById(orderId).populate(
    'restaurantId',
    'name slug logo currency city'
  );
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.tableSessionId.toString() !== session._id.toString()) {
    throw new AppError('Access denied: this order belongs to another table session.', 403);
  }

  return order;
}

export async function listCustomerSessionOrders(incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);

  return Order.find({
    restaurantId: session.restaurantId,
    tableSessionId: session._id,
  }).sort({ createdAt: -1 });
}
