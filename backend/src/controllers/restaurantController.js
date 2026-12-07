import * as restaurantService from '../services/restaurantService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.createRestaurant(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Restaurant created successfully.',
    data: { restaurant },
  });
});

export const getMyRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getMyRestaurant(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: restaurant ? 'Restaurant retrieved successfully.' : 'No restaurant linked yet.',
    data: { restaurant },
  });
});

export const listRestaurants = asyncHandler(async (req, res) => {
  const restaurants = await restaurantService.listRestaurants(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Restaurants retrieved successfully.',
    data: { restaurants },
  });
});

export const getRestaurantById = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getRestaurantById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Restaurant retrieved successfully.',
    data: { restaurant },
  });
});

export const updateRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.updateRestaurant(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Restaurant updated successfully.',
    data: { restaurant },
  });
});
