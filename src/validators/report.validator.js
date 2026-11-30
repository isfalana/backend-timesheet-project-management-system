const { z } = require('zod');
const { TASK_STATUS_LIST, WORK_MODE_LIST } = require('../constants/statuses');
const { uuidSchema, unitIdSchema, nikSchema, dateOnlySchema, booleanQuerySchema } = require('./common.validator');

const dashboardSummarySchema = {
  query: z.object({
    unit_id: unitIdSchema.optional(),
    project_id: uuidSchema.optional(),
    user_id: nikSchema.optional(),
    date: dateOnlySchema.optional(),
  }),
};

const reportFilterSchema = {
  query: z.object({
    unit_id: unitIdSchema.optional(),
    project_id: uuidSchema.optional(),
    user_id: nikSchema.optional(),
    status: z.enum(TASK_STATUS_LIST).optional(),
    work_mode: z.enum(WORK_MODE_LIST).optional(),
    overdue: booleanQuerySchema.optional(),
    start_date: dateOnlySchema.optional(),
    end_date: dateOnlySchema.optional(),
    period: z.enum(['daily', 'weekly', 'monthly', 'custom']).optional(),
  }),
};

const reportExportSchema = {
  query: reportFilterSchema.query.extend({
    type: z.enum(['tasks', 'worklogs', 'completeness']).default('tasks'),
    format: z.enum(['csv']).default('csv'),
  }),
};

module.exports = {
  dashboardSummarySchema,
  reportFilterSchema,
  reportExportSchema,
};
