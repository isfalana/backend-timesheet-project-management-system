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

const previewProjectCode = asyncHandler(async (req, res) => {
  const preview = await projectService.previewProjectCode(req.query, req.user);
  return sendSuccess(res, { data: preview });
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

const listProjectMembers = asyncHandler(async (req, res) => {
  const members = await projectService.listProjectMembers(req.params.id, req.user);
  return sendSuccess(res, { data: members });
});

const addProjectMember = asyncHandler(async (req, res) => {
  const member = await projectService.addProjectMember(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Anggota project berhasil ditambahkan',
    data: member,
  });
});

const updateProjectMember = asyncHandler(async (req, res) => {
  const member = await projectService.updateProjectMember(
    req.params.id,
    req.params.userId,
    req.body,
    req.user,
    req.ip
  );
  return sendSuccess(res, {
    message: 'Role anggota project berhasil diperbarui',
    data: member,
  });
});

const removeProjectMember = asyncHandler(async (req, res) => {
  await projectService.removeProjectMember(req.params.id, req.params.userId, req.user, req.ip);
  return sendSuccess(res, { message: 'Anggota project berhasil dihapus' });
});

module.exports = {
  listProjects,
  getProjectById,
  previewProjectCode,
  createProject,
  updateProject,
  deleteProject,
  listProjectMembers,
  addProjectMember,
  updateProjectMember,
  removeProjectMember,
};
