const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const settingService = require('../services/setting.service');

const getAllSettings = asyncHandler(async (_req, res) => {
  const settings = await settingService.getAllSettings();
  return sendSuccess(res, { data: settings });
});

const updateWorkHoursPolicy = asyncHandler(async (req, res) => {
  const updated = await settingService.updateSetting(
    'work_hours_policy',
    req.body,
    req.user.id,
    'Kebijakan validasi jam kerja harian',
    req.ip
  );
  return sendSuccess(res, {
    message: 'Kebijakan jam kerja harian berhasil diperbarui',
    data: updated,
  });
});

const updateRolePermissions = asyncHandler(async (req, res) => {
  const current = await settingService.getSetting(
    'role_permissions',
    settingService.DEFAULT_ROLE_PERMISSIONS
  );
  const merged = {
    ...current,
    ...req.body,
  };
  const updated = await settingService.updateSetting(
    'role_permissions',
    merged,
    req.user.id,
    'Matriks hak akses per role',
    req.ip
  );
  return sendSuccess(res, {
    message: 'Konfigurasi role dan akses berhasil diperbarui',
    data: updated,
  });
});

module.exports = {
  getAllSettings,
  updateWorkHoursPolicy,
  updateRolePermissions,
};
