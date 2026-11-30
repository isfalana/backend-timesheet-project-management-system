const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const authService = require('../services/auth.service');

const login = asyncHandler(async (req, res) => {
  const identifier = req.body.identifier || req.body.username || req.body.email;
  const result = await authService.login({
    identifier,
    password: req.body.password,
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    message: 'Login berhasil',
    data: result,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refresh({
    refreshToken: req.body.refresh_token,
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    message: 'Token berhasil diperbarui',
    data: result,
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout({
    refreshToken: req.body.refresh_token,
    userId: req.user?.id || null,
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    message: 'Logout berhasil',
  });
});

const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAll(req.user.id, req.ip);
  return sendSuccess(res, {
    message: 'Semua sesi aktif berhasil diakhiri',
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  return sendSuccess(res, {
    data: user,
  });
});

const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body, req.ip);
  return sendSuccess(res, {
    message: 'Profil berhasil diperbarui',
    data: user,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body, req.ip);
  return sendSuccess(res, {
    message: 'Kata sandi berhasil diubah. Silakan login kembali jika diperlukan.',
  });
});

module.exports = {
  login,
  refresh,
  logout,
  logoutAll,
  getMe,
  updateMe,
  changePassword,
};
