const { z } = require('zod');
const {
  booleanQuerySchema,
  roleIdParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listRolesSchema = {
  query: paginationQuerySchema.extend({
    include_deleted: booleanQuerySchema.optional(),
  }),
};

const createRoleSchema = {
  body: z.object({
    nama_role: z.string().trim().min(2).max(60).toUpperCase(),
    izin_akses: z.array(z.string().trim().min(1)).default([]),
  }),
};

const updateRoleSchema = {
  params: roleIdParamSchema,
  body: z.object({
    nama_role: z.string().trim().min(2).max(60).toUpperCase().optional(),
    izin_akses: z.array(z.string().trim().min(1)).optional(),
    is_active: z.boolean().optional(),
  }),
};

module.exports = {
  listRolesSchema,
  roleIdSchema: { params: roleIdParamSchema },
  createRoleSchema,
  updateRoleSchema,
};
