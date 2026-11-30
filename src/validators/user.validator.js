const { z } = require('zod');
const { ROLE_LIST } = require('../constants/roles');
const {
  uuidSchema,
  booleanQuerySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listUsersSchema = {
  query: paginationQuerySchema.extend({
    unit_id: uuidSchema.optional(),
    role: z.enum(ROLE_LIST).optional(),
    is_active: booleanQuerySchema.optional(),
  }),
};

const createUserSchema = {
  body: z.object({
    unit_id: uuidSchema.nullable().optional(),
    username: z
      .string()
      .trim()
      .min(3)
      .max(60)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Username hanya boleh huruf, angka, titik, underscore, atau strip'),
    email: z.string().trim().email('Format email tidak valid').max(150),
    full_name: z.string().trim().min(2).max(150),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128),
    role: z.enum(ROLE_LIST),
    position: z.string().trim().max(120).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    is_active: z.boolean().optional(),
    set_as_unit_head: z.boolean().optional(),
  }),
};

const updateUserSchema = {
  params: idParamSchema,
  body: z.object({
    unit_id: uuidSchema.nullable().optional(),
    username: z
      .string()
      .trim()
      .min(3)
      .max(60)
      .regex(/^[a-zA-Z0-9._-]+$/)
      .optional(),
    email: z.string().trim().email().max(150).optional(),
    full_name: z.string().trim().min(2).max(150).optional(),
    role: z.enum(ROLE_LIST).optional(),
    position: z.string().trim().max(120).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    is_active: z.boolean().optional(),
    set_as_unit_head: z.boolean().optional(),
  }),
};

const resetPasswordSchema = {
  params: idParamSchema,
  body: z.object({
    new_password: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(128),
    must_change_password: z.boolean().optional(),
  }),
};

const userActivitySchema = {
  params: idParamSchema,
  query: paginationQuerySchema,
};

module.exports = {
  listUsersSchema,
  userIdSchema: { params: idParamSchema },
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  userActivitySchema,
};
