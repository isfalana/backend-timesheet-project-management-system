const { z } = require('zod');
const {
  uuidSchema,
  booleanQuerySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listUnitsSchema = {
  query: paginationQuerySchema.extend({
    workspace_id: uuidSchema.optional(),
    is_active: booleanQuerySchema.optional(),
  }),
};

const createUnitSchema = {
  body: z.object({
    workspace_id: uuidSchema.optional(),
    name: z.string().trim().min(2).max(120),
    code: z.string().trim().min(2).max(50).toUpperCase(),
    description: z.string().trim().max(2000).nullable().optional(),
    head_user_id: uuidSchema.nullable().optional(),
    is_active: z.boolean().optional(),
  }),
};

const updateUnitSchema = {
  params: idParamSchema,
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    code: z.string().trim().min(2).max(50).toUpperCase().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    head_user_id: uuidSchema.nullable().optional(),
    is_active: z.boolean().optional(),
  }),
};

const assignUnitHeadSchema = {
  params: idParamSchema,
  body: z.object({
    head_user_id: uuidSchema.nullable(),
  }),
};

const manageUnitMembersSchema = {
  params: idParamSchema,
  body: z.object({
    user_ids: z.array(uuidSchema).min(1, 'Minimal 1 user_id harus dipilih'),
  }),
};

module.exports = {
  listUnitsSchema,
  unitIdSchema: { params: idParamSchema },
  createUnitSchema,
  updateUnitSchema,
  assignUnitHeadSchema,
  manageUnitMembersSchema,
};
