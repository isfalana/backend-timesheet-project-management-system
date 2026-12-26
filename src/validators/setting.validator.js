const { z } = require('zod');

const updateWorkHoursPolicySchema = {
  body: z.object({
    standard_daily_minutes: z.coerce.number().int().min(60).max(1440),
    max_daily_minutes: z.coerce.number().int().min(60).max(1440),
    // Kompatibilitas: UI lama mengirim field ini; UI baru tidak perlu.
    // Backend akan menyamakan warn_over_minutes dengan standard_daily_minutes.
    warn_over_minutes: z.coerce.number().int().min(60).max(1440).optional(),
    allow_future_worklog_days: z.coerce.number().int().min(0).max(30),
  }).refine((v) => v.max_daily_minutes >= v.standard_daily_minutes, {
    message: 'Batas maksimal harian harus lebih besar atau sama dengan jam kerja normal.',
    path: ['max_daily_minutes'],
  }),
};

const updateRolePermissionsSchema = {
  body: z.object({
    ADMIN: z.array(z.string().min(1)).optional(),
    KEPALA_UNIT: z.array(z.string().min(1)).optional(),
    STAFF: z.array(z.string().min(1)).optional(),
  }),
};

module.exports = {
  updateWorkHoursPolicySchema,
  updateRolePermissionsSchema,
};
