import * as offerService from '../services/offerService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createOffer = asyncHandler(async (req, res) => {
  const offer = await offerService.createOffer(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Offer created successfully.',
    data: { offer },
  });
});

export const listOffers = asyncHandler(async (req, res) => {
  const offers = await offerService.listOffers(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Offers retrieved successfully.',
    data: { offers },
  });
});

export const updateOffer = asyncHandler(async (req, res) => {
  const offer = await offerService.updateOffer(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Offer updated successfully.',
    data: { offer },
  });
});

export const deleteOffer = asyncHandler(async (req, res) => {
  const result = await offerService.deleteOffer(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Offer deleted successfully.',
    data: result,
  });
});
