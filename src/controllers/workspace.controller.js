const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const workspaceService = require('../services/workspace.service');

const listWorkspaces = asyncHandler(async (_req, res) => {
  const items = await workspaceService.listWorkspaces();
  return sendSuccess(res, { data: items });
});

const getWorkspaceById = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.getWorkspaceById(req.params.id);
  return sendSuccess(res, { data: workspace });
});

const createWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.createWorkspace(req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Workspace berhasil dibuat',
    data: workspace,
  });
});

const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspace(req.params.id, req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Workspace berhasil diperbarui',
    data: workspace,
  });
});

module.exports = {
  listWorkspaces,
  getWorkspaceById,
  createWorkspace,
  updateWorkspace,
};
