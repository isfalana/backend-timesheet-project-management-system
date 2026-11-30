const { z } = require('zod');
const {
  unitIdSchema,
  roleIdSchema,
  nikSchema,
  booleanQuerySchema,
  nikParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listUsersSchema = {
  query: paginationQuerySchema.extend({
    id_unit: unitIdSchema.optional(),
    unit_id: unitIdSchema.optional(),
    id_role: roleIdSchema.optional(),
    role: z.string().trim().max(60).optional(),
    is_active: booleanQuerySchema.optional(),
    include_deleted: booleanQuerySchema.optional(),
  }),
};

const createUserSchema = {
  body: z.object({
    id_nik: nikSchema,
    id_unit: unitIdSchema,
    id_role: roleIdSchema,
    nama_karyawan: z.string().trim().min(2).max(150),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128),
    set_as_unit_head: z.boolean().optional(),
  }),
};

const updateUserSchema = {
  params: nikParamSchema,
  body: z.object({
    id_unit: unitIdSchema.optional(),
    id_role: roleIdSchema.optional(),
    nama_karyawan: z.string().trim().min(2).max(150).optional(),
    is_active: z.boolean().optional(),
    set_as_unit_head: z.boolean().optional(),
  }),
};

const resetPasswordSchema = {
  params: nikParamSchema,
  body: z.object({
    new_password: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(128),
  }),
};

const userActivitySchema = {
  params: nikParamSchema,
  query: paginationQuerySchema,
};

module.exports = {
  listUsersSchema,
  userIdSchema: { params: nikParamSchema },
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  userActivitySchema,
};
