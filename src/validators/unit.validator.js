const { z } = require('zod');
const {
  uuidSchema,
  nikSchema,
  booleanQuerySchema,
  unitIdParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const codePrefixSchema = z
  .string()
  .trim()
  .min(2, 'Prefix kode unit minimal 2 karakter')
  .max(10, 'Prefix kode unit maksimal 10 karakter')
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9]+$/.test(v), {
    message: 'Prefix kode unit hanya boleh huruf/angka (A-Z, 0-9)',
  });

const listUnitsSchema = {
  query: paginationQuerySchema.extend({
    workspace_id: uuidSchema.optional(),
    is_active: booleanQuerySchema.optional(),
    include_deleted: booleanQuerySchema.optional(),
  }),
};

const createUnitSchema = {
  body: z.object({
    workspace_id: uuidSchema.optional(),
    nama_unit: z.string().trim().min(2).max(120),
    code_prefix: codePrefixSchema,
    nik_karyawan: nikSchema.nullable().optional(),
  }),
};

const updateUnitSchema = {
  params: unitIdParamSchema,
  body: z.object({
    nama_unit: z.string().trim().min(2).max(120).optional(),
    code_prefix: codePrefixSchema.optional(),
    nik_karyawan: nikSchema.nullable().optional(),
    is_active: z.boolean().optional(),
  }),
};

const assignUnitHeadSchema = {
  params: unitIdParamSchema,
  body: z.object({
    nik_karyawan: nikSchema.nullable(),
  }),
};

const manageUnitMembersSchema = {
  params: unitIdParamSchema,
  body: z.object({
    user_ids: z.array(nikSchema).min(1, 'Minimal 1 id_nik harus dipilih'),
  }),
};

module.exports = {
  listUnitsSchema,
  unitIdSchema: { params: unitIdParamSchema },
  createUnitSchema,
  updateUnitSchema,
  assignUnitHeadSchema,
  manageUnitMembersSchema,
};
