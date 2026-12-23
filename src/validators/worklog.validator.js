const { z } = require('zod');
const { WORKLOG_APPROVAL_STATUS_LIST } = require('../constants/statuses');
const {
  uuidSchema,
  unitIdSchema,
  nikSchema,
  dateOnlySchema,
  booleanQuerySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listWorklogsSchema = {
  query: paginationQuerySchema.extend({
    unit_id: unitIdSchema.optional(),
    project_id: uuidSchema.optional(),
    task_id: uuidSchema.optional(),
    user_id: nikSchema.optional(),
    start_date: dateOnlySchema.optional(),
    end_date: dateOnlySchema.optional(),
    approval_status: z.enum(WORKLOG_APPROVAL_STATUS_LIST).optional(),
    only_mine: booleanQuerySchema.optional(),
  }),
};

const createWorklogSchema = {
  body: z.object({
    task_id: uuidSchema,
    work_date: dateOnlySchema,
    duration_minutes: z.coerce.number().int().min(1, 'Durasi minimal 1 menit').max(1440, 'Durasi maksimal 1440 menit per log'),
    description: z.string().trim().min(100, 'Uraian pekerjaan minimal 100 karakter').max(4000),
    progress_percent: z.coerce.number().int().min(0).max(100),
    obstacles: z.string().trim().max(2000).nullable().optional(),
    next_reminder: z.string().trim().max(1000).nullable().optional(),
    mark_submitted: z.boolean().optional(),
  }),
};

const updateWorklogSchema = {
  params: idParamSchema,
  body: z.object({
    work_date: dateOnlySchema.optional(),
    duration_minutes: z.coerce.number().int().min(1).max(1440).optional(),
    description: z.string().trim().min(100, 'Uraian pekerjaan minimal 100 karakter').max(4000).optional(),
    progress_percent: z.coerce.number().int().min(0).max(100).optional(),
    obstacles: z.string().trim().max(2000).nullable().optional(),
    next_reminder: z.string().trim().max(1000).nullable().optional(),
  }),
};

const reviewWorklogSchema = {
  params: idParamSchema,
  body: z.object({
    approval_status: z.enum(['APPROVED', 'REVISION']),
    review_note: z.string().trim().max(2000).nullable().optional(),
  }),
};

module.exports = {
  listWorklogsSchema,
  worklogIdSchema: { params: idParamSchema },
  createWorklogSchema,
  updateWorklogSchema,
  reviewWorklogSchema,
};
