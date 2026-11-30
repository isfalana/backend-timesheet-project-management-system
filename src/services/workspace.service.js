const { Workspace, Unit } = require('../models');
const ApiError = require('../utils/ApiError');
const { recordActivity } = require('./audit.service');

const listWorkspaces = async () => {
  return Workspace.findAll({
    include: [
      {
        model: Unit,
        as: 'units',
        attributes: ['id', 'name', 'code', 'is_active', 'head_user_id'],
      },
    ],
    order: [['created_at', 'ASC']],
  });
};

const getWorkspaceById = async (id) => {
  const workspace = await Workspace.findByPk(id, {
    include: [
      {
        model: Unit,
        as: 'units',
        attributes: ['id', 'name', 'code', 'description', 'is_active', 'head_user_id'],
      },
    ],
  });
  if (!workspace) {
    throw ApiError.notFound('Workspace tidak ditemukan');
  }
  return workspace;
};

const createWorkspace = async (payload, actorId, ipAddress = null) => {
  const workspace = await Workspace.create(payload);
  await recordActivity({
    userId: actorId,
    action: 'WORKSPACE_CREATED',
    entityType: 'workspace',
    entityId: workspace.id,
    metadata: { name: workspace.name, code: workspace.code },
    ipAddress,
  });
  return workspace;
};

const updateWorkspace = async (id, payload, actorId, ipAddress = null) => {
  const workspace = await Workspace.findByPk(id);
  if (!workspace) {
    throw ApiError.notFound('Workspace tidak ditemukan');
  }
  await workspace.update(payload);
  await recordActivity({
    userId: actorId,
    action: 'WORKSPACE_UPDATED',
    entityType: 'workspace',
    entityId: workspace.id,
    metadata: payload,
    ipAddress,
  });
  return workspace;
};

module.exports = {
  listWorkspaces,
  getWorkspaceById,
  createWorkspace,
  updateWorkspace,
};
