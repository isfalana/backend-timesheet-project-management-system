const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const dashboardService = require('../services/dashboard.service');

const getSummary = asyncHandler(async (req, res) => {
  const summary = await dashboardService.getSummary(req.query, req.user);
  return sendSuccess(res, { data: summary });
});

module.exports = {
  getSummary,
};
