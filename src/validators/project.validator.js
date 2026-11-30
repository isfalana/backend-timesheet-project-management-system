const { z } = require('zod');
const { PROJECT_STATUS_LIST, WORK_MODE_LIST } = require('../constants/statuses');
const {
  unitIdSchema,
  dateOnlySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listProjectsSchema = {
  query: paginationQuerySchema.extend({
    unit_id: unitIdSchema.optional(),
    status: z.enum(PROJECT_STATUS_LIST).optional(),
    project_type: z.enum(WORK_MODE_LIST).optional(),
  }),
};

const createProjectSchema = {
  body: z.object({
    unit_id: unitIdSchema.optional(),
    name: z.string().trim().min(2).max(180),
    code: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    project_type: z.enum(WORK_MODE_LIST).default('PROJECT'),
    target: z.string().trim().max(2000).nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    deadline: dateOnlySchema.nullable().optional(),
    status: z.enum(PROJECT_STATUS_LIST).default('ACTIVE'),
  }),
};

const updateProjectSchema = {
  params: idParamSchema,
  body: z.object({
    name: z.string().trim().min(2).max(180).optional(),
    code: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    project_type: z.enum(WORK_MODE_LIST).optional(),
    target: z.string().trim().max(2000).nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    deadline: dateOnlySchema.nullable().optional(),
    status: z.enum(PROJECT_STATUS_LIST).optional(),
  }),
};

module.exports = {
  listProjectsSchema,
  projectIdSchema: { params: idParamSchema },
  createProjectSchema,
  updateProjectSchema,
};
