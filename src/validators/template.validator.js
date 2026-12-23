const { z } = require('zod');
const { TEMPLATE_FREQUENCY_LIST } = require('../constants/statuses');
const {
  uuidSchema,
  unitIdSchema,
  nikSchema,
  booleanQuerySchema,
  dateOnlySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listTemplatesSchema = {
  query: paginationQuerySchema.extend({
    unit_id: unitIdSchema.optional(),
    frequency: z.enum(TEMPLATE_FREQUENCY_LIST).optional(),
    is_active: booleanQuerySchema.optional(),
    include_global: booleanQuerySchema.optional(),
  }),
};

const createTemplateSchema = {
  body: z.object({
    unit_id: unitIdSchema.nullable().optional(),
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).nullable().optional(),
    default_target: z.string().trim().max(1000).nullable().optional(),
    default_duration_minutes: z.coerce.number().int().min(1).max(1440).default(60),
    frequency: z.enum(TEMPLATE_FREQUENCY_LIST).default('DAILY'),
    is_active: z.boolean().optional(),
  }),
};

const updateTemplateSchema = {
  params: idParamSchema,
  body: z.object({
    unit_id: unitIdSchema.nullable().optional(),
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    default_target: z.string().trim().max(1000).nullable().optional(),
    default_duration_minutes: z.coerce.number().int().min(1).max(1440).optional(),
    frequency: z.enum(TEMPLATE_FREQUENCY_LIST).optional(),
    is_active: z.boolean().optional(),
  }),
};

const createTaskFromTemplateSchema = {
  params: idParamSchema,
  body: z.object({
    project_id: uuidSchema,
    assignee_id: nikSchema.nullable().optional(),
    title: z.string().trim().min(2).max(200).optional(),
    deadline: dateOnlySchema.nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
  }),
};

const createTasksFromTemplateBulkSchema = {
  params: idParamSchema,
  body: z.object({
    project_id: uuidSchema,
    assignee_ids: z.array(nikSchema).max(50).optional().default([]),
    title: z.string().trim().min(2).max(200).optional(),
    deadline: dateOnlySchema.nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    client_request_id: z.string().trim().min(8).max(100).optional(),
  }),
};

module.exports = {
  listTemplatesSchema,
  templateIdSchema: { params: idParamSchema },
  createTemplateSchema,
  updateTemplateSchema,
  createTaskFromTemplateSchema,
  createTasksFromTemplateBulkSchema,
};
