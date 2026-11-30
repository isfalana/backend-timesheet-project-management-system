const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const userService = require('../services/user.service');

const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await userService.listUsers(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.id, req.user);
  return sendSuccess(res, { data: user });
});

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Akun pengguna berhasil dibuat',
    data: user,
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Akun pengguna berhasil diperbarui',
    data: user,
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await userService.resetPassword(req.params.id, req.body, req.user.id_nik, req.ip);
  return sendSuccess(res, {
    message: 'Kata sandi pengguna berhasil direset',
    data: result,
  });
});

const getUserActivity = asyncHandler(async (req, res) => {
  const { items, meta } = await userService.getUserActivity(req.params.id, req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  resetPassword,
  getUserActivity,
};
