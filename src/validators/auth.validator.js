const { z } = require('zod');

const loginSchema = {
  body: z.object({
    identifier: z.string().trim().min(1, 'Username atau email wajib diisi').optional(),
    username: z.string().trim().min(1).optional(),
    email: z.string().trim().email().optional(),
    password: z.string().min(1, 'Kata sandi wajib diisi'),
  }).refine((data) => Boolean(data.identifier || data.username || data.email), {
    message: 'Username atau email wajib diisi',
    path: ['identifier'],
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
    full_name: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email('Format email tidak valid').max(150).optional(),
    position: z.string().trim().max(120).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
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
