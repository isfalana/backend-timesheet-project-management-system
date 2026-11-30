const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const worklogService = require('../services/worklog.service');

const listWorklogs = asyncHandler(async (req, res) => {
  const { items, meta } = await worklogService.listWorklogs(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getWorklogById = asyncHandler(async (req, res) => {
  const worklog = await worklogService.getWorklogById(req.params.id, req.user);
  return sendSuccess(res, { data: worklog });
});

const createWorklog = asyncHandler(async (req, res) => {
  const { worklog, meta } = await worklogService.createWorklog(req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Worklog harian berhasil dicatat',
    data: worklog,
    meta,
  });
});

const updateWorklog = asyncHandler(async (req, res) => {
  const { worklog, meta } = await worklogService.updateWorklog(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Worklog berhasil diperbarui',
    data: worklog,
    meta,
  });
});

const deleteWorklog = asyncHandler(async (req, res) => {
  await worklogService.deleteWorklog(req.params.id, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Worklog berhasil dihapus',
  });
});

const reviewWorklog = asyncHandler(async (req, res) => {
  const worklog = await worklogService.reviewWorklog(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: `Worklog ditandai sebagai ${worklog.approval_status}`,
    data: worklog,
  });
});

module.exports = {
  listWorklogs,
  getWorklogById,
  createWorklog,
  updateWorklog,
  deleteWorklog,
  reviewWorklog,
};
