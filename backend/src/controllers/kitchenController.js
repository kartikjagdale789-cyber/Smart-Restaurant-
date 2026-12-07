import * as kitchenStationService from '../services/kitchenStationService.js';
import * as kitchenTicketService from '../services/kitchenTicketService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

// --- Kitchen Stations ---
export const listStations = asyncHandler(async (req, res) => {
  const result = await kitchenStationService.listStations(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen stations retrieved successfully.',
    data: result,
  });
});

export const createStation = asyncHandler(async (req, res) => {
  const station = await kitchenStationService.createStation(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Kitchen station created successfully.',
    data: { station },
  });
});

export const updateStation = asyncHandler(async (req, res) => {
  const station = await kitchenStationService.updateStation(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen station updated successfully.',
    data: { station },
  });
});

export const deleteStation = asyncHandler(async (req, res) => {
  const result = await kitchenStationService.deleteStation(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen station deleted successfully.',
    data: result,
  });
});

// --- Kitchen Tickets ---
export const listTickets = asyncHandler(async (req, res) => {
  const tickets = await kitchenTicketService.listKitchenTickets(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen tickets retrieved successfully.',
    data: { tickets },
  });
});

export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await kitchenTicketService.getKitchenTicketById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen ticket retrieved successfully.',
    data: { ticket },
  });
});

export const acceptTicket = asyncHandler(async (req, res) => {
  const ticket = await kitchenTicketService.acceptKitchenTicket(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Ticket accepted.',
    data: { ticket },
  });
});

export const startTicket = asyncHandler(async (req, res) => {
  const ticket = await kitchenTicketService.startKitchenTicket(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Preparation timer started.',
    data: { ticket },
  });
});

export const markTicketReady = asyncHandler(async (req, res) => {
  const result = await kitchenTicketService.markKitchenTicketReady(req.user, req.params.id);
  const ticket = result.ticket || result;
  const order = result.order || null;
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen ticket marked ready.',
    data: { ticket, order },
  });
});

export const cancelTicket = asyncHandler(async (req, res) => {
  const result = await kitchenTicketService.cancelKitchenTicket(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Kitchen ticket cancelled.',
    data: result,
  });
});

export const updateTicketPriority = asyncHandler(async (req, res) => {
  const ticket = await kitchenTicketService.updateKitchenTicketPriority(
    req.user,
    req.params.id,
    req.body.priority
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: `Ticket priority updated to ${req.body.priority}.`,
    data: { ticket },
  });
});
