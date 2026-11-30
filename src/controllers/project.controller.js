const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const projectService = require('../services/project.service');

const listProjects = asyncHandler(async (req, res) => {
  const { items, meta } = await projectService.listProjects(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getProjectById = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectById(req.params.id, req.user);
  return sendSuccess(res, { data: project });
});

const createProject = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project berhasil dibuat',
    data: project,
  });
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Project berhasil diperbarui',
    data: project,
  });
});

const deleteProject = asyncHandler(async (req, res) => {
  await projectService.deleteProject(req.params.id, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Project berhasil dihapus',
  });
});

module.exports = {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
};
