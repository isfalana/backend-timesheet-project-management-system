const { z } = require('zod');

const uuidSchema = z.string().uuid('Format UUID tidak valid');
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

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort_by: z.string().max(60).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  search: z.string().max(150).optional(),
});

module.exports = {
  uuidSchema,
  dateOnlySchema,
  booleanQuerySchema,
  idParamSchema,
  paginationQuerySchema,
};
