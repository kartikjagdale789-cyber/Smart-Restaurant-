import * as reservationService from '../services/reservationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getAvailability = asyncHandler(async (req, res) => {
  const result = await reservationService.getTableAvailability(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Table availability retrieved successfully.',
    data: result,
  });
});

export const listReservations = asyncHandler(async (req, res) => {
  const result = await reservationService.listReservations(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservations retrieved successfully.',
    data: result,
  });
});

export const getReservationById = asyncHandler(async (req, res) => {
  const reservation = await reservationService.getReservationById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation retrieved successfully.',
    data: { reservation },
  });
});

export const createReservation = asyncHandler(async (req, res) => {
  const reservation = await reservationService.createReservation(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Reservation created successfully.',
    data: { reservation },
  });
});

export const updateReservation = asyncHandler(async (req, res) => {
  const reservation = await reservationService.updateReservation(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation updated successfully.',
    data: { reservation },
  });
});

export const updateReservationStatus = asyncHandler(async (req, res) => {
  const reservation = await reservationService.updateReservationStatus(
    req.user,
    req.params.id,
    req.body.status
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Reservation marked as ${reservation.status}.`,
    data: { reservation },
  });
});

export const deleteReservation = asyncHandler(async (req, res) => {
  const result = await reservationService.deleteReservation(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation deleted successfully.',
    data: result,
  });
});
