import * as salesReportService from '../services/salesReportService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getSalesReport = asyncHandler(async (req, res) => {
  const report = await salesReportService.getSalesReport(req.user, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Sales report generated.',
    data: report,
  });
});
