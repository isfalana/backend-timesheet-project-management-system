const { z } = require('zod');
const { PROJECT_STATUS_LIST, WORK_MODE_LIST } = require('../constants/statuses');
const {
  unitIdSchema,
  dateOnlySchema,
  idParamSchema,
  paginationQuerySchema,
  nikSchema,
} = require('./common.validator');

const percentSchema = z.coerce.number().int().min(0).max(100);

const listProjectsSchema = {
  query: paginationQuerySchema.extend({
    unit_id: unitIdSchema.optional(),
    status: z.enum(PROJECT_STATUS_LIST).optional(),
    project_type: z.enum(WORK_MODE_LIST).optional(),
  }),
};

const nextProjectCodeSchema = {
  query: z.object({
    unit_id: unitIdSchema.optional(),
  }),
};

const createProjectSchema = {
  body: z.object({
    unit_id: unitIdSchema.optional(),
    name: z.string().trim().min(2).max(180),
    code: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    project_type: z.enum(WORK_MODE_LIST).default('PROJECT'),
    start_date: dateOnlySchema.nullable().optional(),
    end_date: dateOnlySchema.nullable().optional(),
    target_completion_percent: percentSchema.default(100),
    current_progress_percent: percentSchema.default(0),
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
    start_date: dateOnlySchema.nullable().optional(),
    end_date: dateOnlySchema.nullable().optional(),
    target_completion_percent: percentSchema.optional(),
    current_progress_percent: percentSchema.optional(),
    status: z.enum(PROJECT_STATUS_LIST).optional(),
  }),
};

const membershipRoleSchema = z.enum(['VIEWER', 'CONTRIBUTOR']);

const projectMemberParamsSchema = z.object({
  id: z.string().trim().min(3).max(64),
  userId: nikSchema,
});

const listProjectMembersSchema = {
  params: idParamSchema,
};

const addProjectMemberSchema = {
  params: idParamSchema,
  body: z.object({
    user_id: nikSchema,
    membership_role: membershipRoleSchema,
  }),
};

const updateProjectMemberSchema = {
  params: projectMemberParamsSchema,
  body: z.object({
    membership_role: membershipRoleSchema,
  }),
};

const removeProjectMemberSchema = {
  params: projectMemberParamsSchema,
};

module.exports = {
  listProjectsSchema,
  projectIdSchema: { params: idParamSchema },
  nextProjectCodeSchema,
  createProjectSchema,
  updateProjectSchema,
  listProjectMembersSchema,
  addProjectMemberSchema,
  updateProjectMemberSchema,
  removeProjectMemberSchema,
};

