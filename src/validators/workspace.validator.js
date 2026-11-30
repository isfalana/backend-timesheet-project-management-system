const { z } = require('zod');
const { idParamSchema } = require('./common.validator');

const createWorkspaceSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(150),
    code: z.string().trim().min(2).max(50).toUpperCase(),
    description: z.string().trim().max(2000).nullable().optional(),
    is_active: z.boolean().optional(),
  }),
};

const updateWorkspaceSchema = {
  params: idParamSchema,
  body: z.object({
    name: z.string().trim().min(2).max(150).optional(),
    code: z.string().trim().min(2).max(50).toUpperCase().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    is_active: z.boolean().optional(),
  }),
};

module.exports = {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  workspaceIdSchema: { params: idParamSchema },
};
