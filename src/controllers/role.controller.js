const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const roleService = require('../services/role.service');

const listRoles = asyncHandler(async (req, res) => {
  const { items, meta } = await roleService.listRoles(req.query);
  return sendSuccess(res, { data: items, meta });
});

const getRoleById = asyncHandler(async (req, res) => {
  const role = await roleService.getRoleById(req.params.id);
  return sendSuccess(res, { data: role });
});

const createRole = asyncHandler(async (req, res) => {
  const role = await roleService.createRole(req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Role berhasil dibuat',
    data: role,
  });
});

const updateRole = asyncHandler(async (req, res) => {
  const role = await roleService.updateRole(req.params.id, req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Role berhasil diperbarui',
    data: role,
  });
});

const deleteRole = asyncHandler(async (req, res) => {
  await roleService.deleteRole(req.params.id, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Role berhasil dihapus',
  });
});

module.exports = {
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
