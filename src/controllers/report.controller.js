const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const reportService = require('../services/report.service');

const getTasksReport = asyncHandler(async (req, res) => {
  const report = await reportService.getTasksReport(req.query, req.user);
  return sendSuccess(res, { data: report });
});

const getWorklogsReport = asyncHandler(async (req, res) => {
  const report = await reportService.getWorklogsReport(req.query, req.user);
  return sendSuccess(res, { data: report });
});

const getWorklogCompletenessReport = asyncHandler(async (req, res) => {
  const report = await reportService.getWorklogCompletenessReport(req.query, req.user);
  return sendSuccess(res, { data: report });
});

const exportReport = asyncHandler(async (req, res) => {
  const { filename, csvContent } = await reportService.exportReportCsv(req.query, req.user);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csvContent);
});

module.exports = {
  getTasksReport,
  getWorklogsReport,
  getWorklogCompletenessReport,
  exportReport,
};
