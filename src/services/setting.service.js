const { SystemSetting, Role } = require('../models');
const { recordActivity } = require('./audit.service');

const DEFAULT_WORK_HOURS_POLICY = Object.freeze({
  standard_daily_minutes: 480,
  max_daily_minutes: 1440,
  warn_over_minutes: 480,
  allow_future_worklog_days: 0,
});

const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  ADMIN: [
    'workspace:manage',
    'unit:manage',
    'role:manage',
    'user:manage',
    'template:manage_global',
    'project:manage_all',
    'task:manage_all',
    'task:approve',
    'worklog:manage_all',
    'dashboard:global',
    'report:global_export',
    'settings:manage',
  ],
  KEPALA_UNIT: [
    'unit:view_own',
    'template:manage_unit',
    'project:manage_unit',
    'task:manage_unit',
    'task:approve_unit',
    'worklog:view_unit',
    'worklog:review_unit',
    'dashboard:unit',
    'report:unit_export',
  ],
  STAFF: [
    'project:view_unit',
    'task:view_own',
    'task:create_own',
    'task:update_own',
    'subtask:manage_own',
    'worklog:manage_own',
    'dashboard:own',
    'profile:manage_own',
  ],
});

const getSetting = async (key, defaultValue = null) => {
  const record = await SystemSetting.findByPk(key);
  if (!record) {
    return defaultValue;
  }
  return record.value;
};

const getWorkHoursPolicy = async () => {
  const stored = await getSetting('work_hours_policy', null);
  const merged = {
    ...DEFAULT_WORK_HOURS_POLICY,
    ...(stored || {}),
  };

  // Sederhanakan perilaku: "jam kerja normal" adalah ambang peringatan.
  // Normalisasi ini juga menjaga kompatibilitas data lama yang mungkin
  // masih memiliki warn_over_minutes berbeda dari standard_daily_minutes.
  if (merged.standard_daily_minutes != null) {
    merged.warn_over_minutes = merged.standard_daily_minutes;
  }

  return merged;
};

const getAllSettings = async () => {
  const [rows, roles] = await Promise.all([
    SystemSetting.findAll({ order: [['key', 'ASC']] }),
    Role.findAll({ order: [['id_role', 'ASC']] }),
  ]);

  const map = {};
  for (const row of rows) {
    map[row.key] = {
      key: row.key,
      value: row.value,
      description: row.description,
      updated_by: row.updated_by,
      updated_at: row.updated_at,
    };
  }

  if (!map.work_hours_policy) {
    map.work_hours_policy = {
      key: 'work_hours_policy',
      value: DEFAULT_WORK_HOURS_POLICY,
      description: 'Kebijakan validasi jam kerja harian',
      updated_by: null,
      updated_at: null,
    };
  } else if (map.work_hours_policy.value?.standard_daily_minutes != null) {
    // Normalisasi tampilan/kompatibilitas: jam normal = ambang peringatan.
    map.work_hours_policy = {
      ...map.work_hours_policy,
      value: {
        ...map.work_hours_policy.value,
        warn_over_minutes: map.work_hours_policy.value.standard_daily_minutes,
      },
    };
  }

  const rolePermissionsFromDb = roles.reduce((acc, role) => {
    acc[role.nama_role] = role.izin_akses;
    return acc;
  }, {});

  map.role_permissions = {
    key: 'role_permissions',
    value: Object.keys(rolePermissionsFromDb).length > 0 ? rolePermissionsFromDb : DEFAULT_ROLE_PERMISSIONS,
    description: 'Matriks hak akses per role dari tabel roles',
    updated_by: null,
    updated_at: null,
  };

  return map;
};

const updateSetting = async (key, value, actorId, description = null, ipAddress = null) => {
  const existing = await SystemSetting.findByPk(key);
  let record;
  if (existing) {
    record = await existing.update({
      value,
      description: description !== null ? description : existing.description,
      updated_by: actorId,
    });
  } else {
    record = await SystemSetting.create({
      key,
      value,
      description,
      updated_by: actorId,
    });
  }

  await recordActivity({
    userId: actorId,
    action: 'SETTING_UPDATED',
    entityType: 'system_setting',
    metadata: { key, value },
    ipAddress,
  });

  return record;
};

const syncRolePermissions = async (payload, actorId, ipAddress = null) => {
  for (const [namaRole, izinAkses] of Object.entries(payload)) {
    if (Array.isArray(izinAkses)) {
      await Role.update({ izin_akses: izinAkses }, { where: { nama_role: namaRole } });
    }
  }
  return updateSetting(
    'role_permissions',
    payload,
    actorId,
    'Matriks hak akses per role',
    ipAddress
  );
};

module.exports = {
  DEFAULT_WORK_HOURS_POLICY,
  DEFAULT_ROLE_PERMISSIONS,
  getSetting,
  getWorkHoursPolicy,
  getAllSettings,
  updateSetting,
  syncRolePermissions,
};
