const { z } = require('zod');

const loginSchema = {
  body: z
    .object({
      id_nik: z.string().trim().min(1, 'id_nik wajib diisi').max(8, 'id_nik maksimal 8 karakter').optional(),
      identifier: z.string().trim().min(1, 'id_nik wajib diisi').max(8, 'id_nik maksimal 8 karakter').optional(),
      password: z.string().min(1, 'Kata sandi wajib diisi'),
    })
    .refine((data) => Boolean(data.id_nik || data.identifier), {
      message: 'id_nik wajib diisi',
      path: ['id_nik'],
    }),
};

const refreshSchema = {
  body: z.object({
    refresh_token: z.string().min(20, 'Refresh token wajib diisi'),
  }),
};

const logoutSchema = {
  body: z.object({
    refresh_token: z.string().min(20, 'Refresh token wajib diisi'),
  }),
};

const updateProfileSchema = {
  body: z.object({
    nama_karyawan: z.string().trim().min(2).max(150),
  }),
};

const changePasswordSchema = {
  body: z.object({
    current_password: z.string().min(1, 'Kata sandi saat ini wajib diisi'),
    new_password: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(128),
  }),
};

module.exports = {
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateProfileSchema,
  changePasswordSchema,
};
