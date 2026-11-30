const { z } = require('zod');

const uuidSchema = z
  .string()
  .trim()
  .min(3, 'Format ID tidak valid')
  .max(64, 'Format ID terlalu panjang')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Format ID tidak valid');
const unitIdSchema = z.string().trim().min(1, 'id_unit wajib diisi').max(20, 'id_unit maksimal 20 karakter');
const roleIdSchema = z.string().trim().min(1, 'id_role wajib diisi').max(20, 'id_role maksimal 20 karakter');
const nikSchema = z
  .string()
  .trim()
  .min(1, 'id_nik wajib diisi')
  .max(32, 'id_nik maksimal 32 karakter')
  .regex(/^[a-zA-Z0-9._-]+$/, 'id_nik hanya boleh huruf, angka, titik, underscore, atau strip');

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((val) => {
    const dt = new Date(`${val}T00:00:00Z`);
    return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === val;
  }, 'Tanggal tidak valid');

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => (typeof val === 'boolean' ? val : val === 'true'));

const idParamSchema = z.object({
  id: uuidSchema,
});

const unitIdParamSchema = z.object({
  id: unitIdSchema,
});

const roleIdParamSchema = z.object({
  id: roleIdSchema,
});

const nikParamSchema = z.object({
  id: nikSchema,
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort_by: z.string().max(60).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  search: z.string().max(150).optional(),
});

module.exports = {
  uuidSchema,
  unitIdSchema,
  roleIdSchema,
  nikSchema,
  dateOnlySchema,
  booleanQuerySchema,
  idParamSchema,
  unitIdParamSchema,
  roleIdParamSchema,
  nikParamSchema,
  paginationQuerySchema,
};
