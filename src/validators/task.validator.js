const { z } = require('zod');
const {
  TASK_STATUS_LIST,
  WORK_MODE_LIST,
  PRIORITY_LIST,
  COMMENT_TYPE_LIST,
} = require('../constants/statuses');
const {
  uuidSchema,
  unitIdSchema,
  nikSchema,
  dateOnlySchema,
  booleanQuerySchema,
  idParamSchema,
  paginationQuerySchema,
} = require('./common.validator');

const listTasksSchema = {
  query: paginationQuerySchema.extend({
    unit_id: unitIdSchema.optional(),
    project_id: uuidSchema.optional(),
    assignee_id: nikSchema.optional(),
    status: z.enum(TASK_STATUS_LIST).optional(),
    work_mode: z.enum(WORK_MODE_LIST).optional(),
    priority: z.enum(PRIORITY_LIST).optional(),
    overdue: booleanQuerySchema.optional(),
    due_soon_days: z.coerce.number().int().min(1).max(30).optional(),
    only_mine: booleanQuerySchema.optional(),
  }),
};

const createTaskSchema = {
  body: z.object({
    project_id: uuidSchema,
    template_id: uuidSchema.nullable().optional(),
    assignee_id: nikSchema.nullable().optional(),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).nullable().optional(),
    target: z.string().trim().max(2000).nullable().optional(),
    work_mode: z.enum(WORK_MODE_LIST).optional(),
    priority: z.enum(PRIORITY_LIST).default('MEDIUM'),
    status: z.enum(['DRAFT', 'IN_PROGRESS']).default('DRAFT'),
    progress_percent: z.coerce.number().int().min(0).max(100).default(0),
    estimated_minutes: z.coerce.number().int().min(0).max(100000).nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    deadline: dateOnlySchema.nullable().optional(),
    reminder_note: z.string().trim().max(1000).nullable().optional(),
    subtasks: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          sort_order: z.coerce.number().int().min(0).optional(),
        })
      )
      .max(50)
      .optional(),
  }),
};

const updateTaskSchema = {
  params: idParamSchema,
  body: z.object({
    assignee_id: nikSchema.nullable().optional(),
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    target: z.string().trim().max(2000).nullable().optional(),
    result_summary: z.string().trim().max(4000).nullable().optional(),
    work_mode: z.enum(WORK_MODE_LIST).optional(),
    priority: z.enum(PRIORITY_LIST).optional(),
    progress_percent: z.coerce.number().int().min(0).max(100).optional(),
    estimated_minutes: z.coerce.number().int().min(0).max(100000).nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    deadline: dateOnlySchema.nullable().optional(),
    reminder_note: z.string().trim().max(1000).nullable().optional(),
  }),
};

const changeTaskStatusSchema = {
  params: idParamSchema,
  body: z.object({
    status: z.enum(TASK_STATUS_LIST),
    progress_percent: z.coerce.number().int().min(0).max(100).optional(),
    result_summary: z.string().trim().max(4000).nullable().optional(),
    note: z.string().trim().max(2000).nullable().optional(),
  }),
};

const createSubtaskSchema = {
  params: idParamSchema,
  body: z.object({
    title: z.string().trim().min(1).max(200),
    sort_order: z.coerce.number().int().min(0).optional(),
  }),
};

const updateSubtaskSchema = {
  params: z.object({
    id: uuidSchema,
    subtaskId: uuidSchema,
  }),
  body: z.object({
    title: z.string().trim().min(1).max(200).optional(),
    is_completed: z.boolean().optional(),
    sort_order: z.coerce.number().int().min(0).optional(),
  }),
};

const deleteSubtaskSchema = {
  params: z.object({
    id: uuidSchema,
    subtaskId: uuidSchema,
  }),
};

const dailyChecklistQuerySchema = {
  params: idParamSchema,
  query: z.object({
    work_date: dateOnlySchema.optional(),
    user_id: nikSchema.optional(),
  }),
};

const dailyChecklistParamSchema = {
  params: z.object({
    id: uuidSchema,
    checkId: uuidSchema,
  }),
};

const updateDailyChecklistSchema = {
  ...dailyChecklistParamSchema,
  body: z.object({
    is_completed: z.boolean(),
  }),
};

const createCommentSchema = {
  params: idParamSchema,
  body: z.object({
    comment_type: z.enum(COMMENT_TYPE_LIST).default('NOTE'),
    content: z.string().trim().min(1, 'Isi catatan tidak boleh kosong').max(3000),
  }),
};

const attachmentParamSchema = {
  params: z.object({
    id: uuidSchema,
    attachmentId: uuidSchema,
  }),
};

const uploadAttachmentSchema = {
  params: idParamSchema,
  body: z.object({
    worklog_id: uuidSchema.nullable().optional(),
  }),
};

const createTasksBulkSchema = {
  body: z.object({
    project_id: uuidSchema,
    template_id: uuidSchema.nullable().optional(),
    assignee_ids: z.array(nikSchema).max(50).optional().default([]),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).nullable().optional(),
    target: z.string().trim().max(2000).nullable().optional(),
    work_mode: z.enum(WORK_MODE_LIST).optional(),
    priority: z.enum(PRIORITY_LIST).default('MEDIUM'),
    status: z.enum(['DRAFT', 'IN_PROGRESS']).default('DRAFT'),
    progress_percent: z.coerce.number().int().min(0).max(100).default(0),
    estimated_minutes: z.coerce.number().int().min(0).max(100000).nullable().optional(),
    start_date: dateOnlySchema.nullable().optional(),
    deadline: dateOnlySchema.nullable().optional(),
    reminder_note: z.string().trim().max(1000).nullable().optional(),
    subtasks: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          sort_order: z.coerce.number().int().min(0).optional(),
        })
      )
      .max(50)
      .optional(),
    client_request_id: z.string().trim().min(8).max(100).optional(),
  }),
};

module.exports = {
  listTasksSchema,
  taskIdSchema: { params: idParamSchema },
  createTaskSchema,
  createTasksBulkSchema,
  updateTaskSchema,
  changeTaskStatusSchema,
  createSubtaskSchema,
  updateSubtaskSchema,
  deleteSubtaskSchema,
  dailyChecklistQuerySchema,
  updateDailyChecklistSchema,
  createCommentSchema,
  attachmentParamSchema,
  uploadAttachmentSchema,
};
