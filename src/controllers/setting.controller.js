const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const settingService = require('../services/setting.service');

const getAllSettings = asyncHandler(async (_req, res) => {
  const settings = await settingService.getAllSettings();
  return sendSuccess(res, { data: settings });
});

const updateWorkHoursPolicy = asyncHandler(async (req, res) => {
  // UI disederhanakan: jam kerja normal = ambang peringatan.
  // Tetap simpan warn_over_minutes untuk kompatibilitas policy/worklog lama.
  const payload = {
    standard_daily_minutes: req.body.standard_daily_minutes,
    max_daily_minutes: req.body.max_daily_minutes,
    warn_over_minutes: req.body.standard_daily_minutes,
    allow_future_worklog_days: req.body.allow_future_worklog_days,
  };

  const updated = await settingService.updateSetting(
    'work_hours_policy',
    payload,
    req.user.id_nik,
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
  const updated = await settingService.syncRolePermissions(merged, req.user.id_nik, req.ip);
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
