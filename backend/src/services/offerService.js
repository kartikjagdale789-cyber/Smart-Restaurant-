import mongoose from 'mongoose';
import { MenuItem } from '../models/MenuItem.js';
import { Offer } from '../models/Offer.js';
import { AppError } from '../utils/AppError.js';
import { assertSameTenant, resolveScopedRestaurantId } from '../utils/tenantScope.js';

async function validateApplicableItems(restaurantId, itemIds = []) {
  if (!itemIds || itemIds.length === 0) return [];
  const validIds = itemIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (validIds.length !== itemIds.length) {
    throw new AppError('One or more applicable item IDs are invalid.', 400);
  }
  const count = await MenuItem.countDocuments({
    _id: { $in: validIds },
    restaurantId,
  });
  if (count !== validIds.length) {
    throw new AppError('All applicable items must belong to your restaurant.', 400);
  }
  return validIds;
}

export async function createOffer(actor, payload) {
  const restaurantId = resolveScopedRestaurantId(actor, payload.restaurantId);
  const applicableItems = await validateApplicableItems(restaurantId, payload.applicableItems);

  if (payload.comboConfig?.rewardItemId) {
    await validateApplicableItems(restaurantId, [payload.comboConfig.rewardItemId]);
  }

  const { restaurantId: _ignored, ...rest } = payload;
  const offer = await Offer.create({
    ...rest,
    applicableItems,
    restaurantId,
  });

  return offer.populate('applicableItems', 'name price');
}

export async function listOffers(actor, query = {}) {
  const restaurantId = resolveScopedRestaurantId(actor, query.restaurantId);
  const filter = { restaurantId };
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;

  return Offer.find(filter)
    .populate('applicableItems', 'name price')
    .sort({ createdAt: -1 });
}

export async function updateOffer(actor, offerId, payload) {
  const offer = await Offer.findById(offerId);
  if (!offer) {
    throw new AppError('Offer not found.', 404);
  }
  assertSameTenant(actor, offer.restaurantId);

  if (payload.applicableItems) {
    payload.applicableItems = await validateApplicableItems(
      offer.restaurantId,
      payload.applicableItems
    );
  }

  const nextStart = payload.startDate || offer.startDate;
  const nextEnd = payload.endDate || offer.endDate;
  if (nextEnd < nextStart) {
    throw new AppError('End date must be on or after start date.', 400);
  }

  Object.assign(offer, payload);
  await offer.save();
  return offer.populate('applicableItems', 'name price');
}

export async function deleteOffer(actor, offerId) {
  const offer = await Offer.findById(offerId);
  if (!offer) {
    throw new AppError('Offer not found.', 404);
  }
  assertSameTenant(actor, offer.restaurantId);

  await offer.deleteOne();
  return { deletedId: offerId };
}
