import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { BillingAuditLog } from '../models/BillingAuditLog.js';
import { BillingSession } from '../models/BillingSession.js';
import { Category } from '../models/Category.js';
import { Invoice } from '../models/Invoice.js';
import { MenuItem } from '../models/MenuItem.js';
import { Offer } from '../models/Offer.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantTable } from '../models/RestaurantTable.js';
import { TableSession } from '../models/TableSession.js';
import {
  emitBillingSessionEvent,
  emitCustomerOrderEvent,
  emitStaffEvent,
} from '../sockets/realtimeEvents.js';
import { generateInvoiceForBillingSession } from './billingService.js';
import {
  attachOrderToBillingSession,
  findOrCreateActiveBillingSession,
  getPopulatedBillingSession,
  syncBillingSessionAfterInvoiceSettlement,
} from './billingSessionService.js';
import { createNotification } from './notificationService.js';
import { AppError } from '../utils/AppError.js';
import { calculateBillTotals, round2 } from '../utils/billingCalculator.js';
import { generateSecureToken, hashToken } from '../utils/cryptoTokens.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';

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

  const openBilling = await BillingSession.findOne({
    restaurantId: restaurant._id,
    tableId: table._id,
    isActiveTableBill: true,
  });
  const activeBillingBundle = openBilling
    ? await getPopulatedBillingSession(openBilling._id)
    : null;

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
    activeBillingSession: activeBillingBundle?.billingSession || null,
    activeBillingOrders: activeBillingBundle?.orders || [],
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

  const billingSession = await findOrCreateActiveBillingSession({
    restaurantId: restaurant._id,
    table,
    tableSessionId: session._id,
  });

  const orderPayload = {
    restaurantId: restaurant._id,
    tableId: table._id,
    tableNumber: table.tableNumber,
    tableSessionId: session._id,
    billingSessionId: billingSession._id,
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
  const updatedBillingSession = await attachOrderToBillingSession({
    billingSession,
    order,
    restaurant,
  });
  const freshOrder = await Order.findById(order._id);

  // Atomically mark table as occupied if it was available or reserved
  await RestaurantTable.findOneAndUpdate(
    { _id: table._id, status: { $in: ['available', 'reserved'] } },
    { $set: { status: 'occupied' } }
  );

  await createNotification({
    restaurantId: restaurant._id,
    recipientRole: 'staff',
    type: 'new_qr_order',
    title: `New Order ${freshOrder.orderNumber} (Table ${freshOrder.tableNumber})`,
    message: `${freshOrder.items.length} item(s) (Round #${freshOrder.roundNumber}) awaiting staff verification.`,
    relatedOrderId: freshOrder._id,
  });

  emitStaffEvent(restaurant._id, 'staff:new-order', {
    order: freshOrder,
    billingSession: updatedBillingSession,
  });
  emitCustomerOrderEvent(freshOrder, 'order:placed', {
    billingSession: updatedBillingSession,
  });

  return freshOrder;
}

export async function getCustomerOrder(orderId, incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const order = await Order.findById(orderId).populate(
    'restaurantId',
    'name slug logo currency city settings.taxEnabled settings.defaultTaxRate'
  );
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.tableSessionId.toString() !== session._id.toString()) {
    throw new AppError('Access denied: this order belongs to another table session.', 403);
  }

  return order;
}

export async function getCustomerOrderWithBilling(orderId, incomingSessionToken = '') {
  const order = await getCustomerOrder(orderId, incomingSessionToken);
  let bundle = null;
  if (order.billingSessionId) {
    bundle = await getPopulatedBillingSession(order.billingSessionId);
  }
  return {
    order,
    billingSession: bundle?.billingSession || null,
    sessionOrders: bundle?.orders || [order],
    allItems: bundle?.allItems || order.items,
  };
}

export async function listCustomerSessionOrders(incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);

  return Order.find({
    restaurantId: session.restaurantId,
    tableSessionId: session._id,
  }).sort({ createdAt: -1 });
}

export async function getCustomerActiveBillingSummary(incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);
  const openBilling = await BillingSession.findOne({
    restaurantId: session.restaurantId,
    tableId: session.tableId,
    isActiveTableBill: true,
  });
  if (!openBilling) {
    return { billingSession: null, sessionOrders: [], allItems: [] };
  }
  const bundle = await getPopulatedBillingSession(openBilling._id);
  return {
    billingSession: bundle?.billingSession || null,
    sessionOrders: bundle?.orders || [],
    allItems: bundle?.allItems || [],
  };
}

/**
 * Ensures an active invoice exists for a customer order and creates ONE full-bill Razorpay order.
 * Never creates per-friend transactions or partial customer payment links.
 */
export async function createCustomerFullBillRazorpayOrder(orderId, incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError('Invalid order ID.', 400);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  if (order.tableSessionId?.toString() !== session._id.toString()) {
    throw new AppError('Access denied: this order belongs to another table session.', 403);
  }
  if (['rejected', 'cancelled'].includes(order.orderStatus)) {
    throw new AppError('Rejected or cancelled orders cannot be paid.', 400);
  }
  if (['PAID', 'paid'].includes(order.paymentStatus)) {
    throw new AppError('This order is already paid in full.', 400);
  }

  if (!env.isRazorpayConfigured) {
    throw new AppError(
      'Online payment gateway is not configured yet. Collect equal shares from friends and pay the full bill at the counter / POS.',
      503
    );
  }

  const restaurant = await Restaurant.findById(order.restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  let billingSession = order.billingSessionId
    ? await BillingSession.findById(order.billingSessionId)
    : null;
  if (!billingSession) {
    const table = order.tableId ? await RestaurantTable.findById(order.tableId) : null;
    billingSession = await findOrCreateActiveBillingSession({
      restaurantId: restaurant._id,
      table,
      tableSessionId: session._id,
    });
    await attachOrderToBillingSession({ billingSession, order, restaurant });
  }

  if (billingSession.sessionStatus === 'PAID' || billingSession.paymentStatus === 'PAID') {
    throw new AppError('This billing session is already paid in full.', 400);
  }

  const invoice = await generateInvoiceForBillingSession(
    {
      _id: order.acceptedBy || restaurant.owner,
      role: 'restaurant_owner',
      restaurantId: restaurant._id,
    },
    billingSession._id
  );

  const fullBalance = round2(invoice.remainingBalance);
  if (fullBalance <= 0) {
    throw new AppError('This bill has no remaining balance.', 400);
  }

  const authHeader = Buffer.from(
    `${env.razorpay.keyId}:${env.razorpay.keySecret}`
  ).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(fullBalance * 100),
      currency: restaurant.currency || 'INR',
      receipt: invoice.invoiceNumber,
      notes: {
        invoiceId: invoice._id.toString(),
        billingSessionId: billingSession._id.toString(),
        restaurantId: restaurant._id.toString(),
        orderId: order._id.toString(),
      },
    }),
  });

  const rpOrder = await response.json();
  if (!response.ok) {
    throw new AppError(
      rpOrder?.error?.description || 'Failed to initiate Razorpay checkout.',
      502
    );
  }

  await BillingSession.findByIdAndUpdate(billingSession._id, {
    $set: {
      sessionStatus: 'PAYMENT_PENDING',
      pendingGatewayOrderId: rpOrder.id,
    },
  });

  return {
    gatewayOrderId: rpOrder.id,
    amount: fullBalance,
    amountInSubunits: rpOrder.amount,
    currency: rpOrder.currency,
    keyId: env.razorpay.keyId,
    invoiceId: invoice._id,
    billingSessionId: billingSession._id,
  };
}

export async function cancelPendingCustomerCheckout(orderId, incomingSessionToken = '') {
  const session = await resolveSessionStrictly(incomingSessionToken);
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError('Invalid order ID.', 400);
  }
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  if (order.tableSessionId?.toString() !== session._id.toString()) {
    throw new AppError('Access denied: this order belongs to another table session.', 403);
  }
  if (!order.billingSessionId) return { billingSession: null };

  const updated = await BillingSession.findOneAndUpdate(
    {
      _id: order.billingSessionId,
      sessionStatus: 'PAYMENT_PENDING',
      paidAmount: 0,
    },
    {
      $set: {
        sessionStatus: 'OPEN',
        pendingGatewayOrderId: null,
      },
    },
    { new: true }
  );
  if (updated) emitBillingSessionEvent(updated);
  return { billingSession: updated };
}

/**
 * Verifies Razorpay signature and records ONE complete full-bill payment.
 * Updates BillingSession, Invoice & all linked Orders to PAID only after successful verification.
 */
export async function verifyCustomerFullBillRazorpayPayment(
  orderId,
  payload,
  incomingSessionToken = ''
) {
  const session = await resolveSessionStrictly(incomingSessionToken);

  if (!env.isRazorpayConfigured) {
    throw new AppError('Razorpay gateway is not configured on the server.', 503);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  if (order.tableSessionId?.toString() !== session._id.toString()) {
    throw new AppError('Access denied: this order belongs to another table session.', 403);
  }

  const revertPendingIfUnpaid = async () => {
    if (order.billingSessionId) {
      await BillingSession.findOneAndUpdate(
        { _id: order.billingSessionId, sessionStatus: 'PAYMENT_PENDING', paidAmount: 0 },
        { $set: { sessionStatus: 'OPEN', pendingGatewayOrderId: null } }
      );
    }
  };

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${payload.razorpay_order_id}|${payload.razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(payload.razorpay_signature || ''), 'utf8');
  const expBuf = Buffer.from(expectedSignature, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    await revertPendingIfUnpaid();
    throw new AppError('Payment signature verification failed.', 400);
  }

  const authHeader = Buffer.from(
    `${env.razorpay.keyId}:${env.razorpay.keySecret}`
  ).toString('base64');
  const payRes = await fetch(
    `https://api.razorpay.com/v1/payments/${payload.razorpay_payment_id}`,
    { headers: { Authorization: `Basic ${authHeader}` } }
  );
  const rpPayment = await payRes.json();
  if (!payRes.ok || !['captured', 'authorized'].includes(rpPayment.status)) {
    await revertPendingIfUnpaid();
    throw new AppError('Payment could not be confirmed as captured.', 400);
  }

  const verifiedAmount = round2(Number(rpPayment.amount) / 100);

  return runWithOptionalTransaction(async (txSession) => {
    const opts = txSession ? { session: txSession } : {};

    const invoiceFilter = order.billingSessionId
      ? { billingSessionId: order.billingSessionId, status: 'active' }
      : { orderId: order._id, status: 'active' };
    const invoice = await Invoice.findOne(invoiceFilter, null, opts);
    if (!invoice) {
      throw new AppError('Invoice not found for this billing session.', 404);
    }

    const existingPay = await Payment.findOne(
      { gatewayPaymentId: payload.razorpay_payment_id },
      null,
      opts
    );
    if (existingPay) {
      const freshOrder = await Order.findById(order._id, null, opts).populate(
        'restaurantId',
        'name slug logo currency city'
      );
      const bs = order.billingSessionId
        ? await BillingSession.findById(order.billingSessionId, null, opts)
        : null;
      return { order: freshOrder, invoice, billingSession: bs };
    }

    if (verifiedAmount + 0.01 < round2(invoice.remainingBalance)) {
      await revertPendingIfUnpaid();
      throw new AppError(
        'Customer checkout requires full bill settlement in one transaction.',
        400
      );
    }

    const updatedInvoice = await Invoice.findOneAndUpdate(
      {
        _id: invoice._id,
        remainingBalance: { $gt: 0 },
      },
      {
        $set: {
          amountPaid: invoice.grandTotal,
          remainingBalance: 0,
          paymentStatus: 'PAID',
        },
      },
      { new: true, ...opts }
    );

    if (!updatedInvoice) {
      throw new AppError('Invoice is already paid.', 400);
    }

    const [createdPayment] = await Payment.create(
      [
        {
          restaurantId: invoice.restaurantId,
          invoiceId: invoice._id,
          orderId: invoice.orderId,
          billingSessionId: invoice.billingSessionId || order.billingSessionId || null,
          paymentReference: `PAY-${Date.now().toString().slice(-6)}-${crypto
            .randomBytes(4)
            .toString('hex')
            .toUpperCase()}`,
          method: 'online',
          amount: verifiedAmount,
          status: 'completed',
          notes: `Customer Full Bill Razorpay ${payload.razorpay_payment_id}`,
          gateway: 'razorpay',
          gatewayOrderId: payload.razorpay_order_id,
          gatewayPaymentId: payload.razorpay_payment_id,
          gatewaySignature: payload.razorpay_signature,
          processedBy: invoice.generatedBy,
          paidAt: new Date(),
        },
      ],
      opts
    );

    let updatedBillingSession = null;
    if (invoice.billingSessionId || order.billingSessionId) {
      updatedBillingSession = await syncBillingSessionAfterInvoiceSettlement({
        billingSessionId: invoice.billingSessionId || order.billingSessionId,
        invoice: updatedInvoice,
        amountPaid: invoice.grandTotal,
        remainingBalance: 0,
        paymentStatus: 'PAID',
        opts,
      });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          paidAmount: invoice.grandTotal,
          paymentStatus: 'PAID',
        },
      },
      { new: true, ...opts }
    ).populate('restaurantId', 'name slug logo currency city');

    await BillingAuditLog.create(
      [
        {
          restaurantId: invoice.restaurantId,
          actorId: null,
          actorRole: 'customer',
          action: 'RAZORPAY_VERIFIED',
          orderId: order._id,
          invoiceId: invoice._id,
          paymentId: createdPayment._id,
          details: {
            billingSessionId: invoice.billingSessionId || null,
            amount: verifiedAmount,
            paymentStatus: 'PAID',
          },
        },
      ],
      opts
    );

    if (updatedBillingSession) {
      emitBillingSessionEvent(updatedBillingSession);
    }
    emitStaffEvent(invoice.restaurantId, 'staff:order-paid', {
      order: updatedOrder,
      billingSession: updatedBillingSession,
    });
    emitCustomerOrderEvent(updatedOrder, 'order:paid', {
      billingSession: updatedBillingSession,
    });

    return { order: updatedOrder, invoice: updatedInvoice, billingSession: updatedBillingSession };
  });
}
