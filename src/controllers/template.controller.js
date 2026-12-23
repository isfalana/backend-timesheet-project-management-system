const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const templateService = require('../services/template.service');

const listTemplates = asyncHandler(async (req, res) => {
  const { items, meta } = await templateService.listTemplates(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getTemplateById = asyncHandler(async (req, res) => {
  const template = await templateService.getTemplateById(req.params.id, req.user);
  return sendSuccess(res, { data: template });
});

const createTemplate = asyncHandler(async (req, res) => {
  const template = await templateService.createTemplate(req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Template aktivitas berhasil dibuat',
    data: template,
  });
});

const updateTemplate = asyncHandler(async (req, res) => {
  const template = await templateService.updateTemplate(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Template aktivitas berhasil diperbarui',
    data: template,
  });
});

const deleteTemplate = asyncHandler(async (req, res) => {
  await templateService.deleteTemplate(req.params.id, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Template aktivitas berhasil dihapus',
  });
});

const createTaskFromTemplate = asyncHandler(async (req, res) => {
  const task = await templateService.createTaskFromTemplate(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task rutin berhasil dibuat dari template',
    data: task,
  });
});

const createTasksFromTemplateBulk = asyncHandler(async (req, res) => {
  const result = await templateService.createTasksFromTemplateBulk(req.params.id, req.body, req.user, req.ip);
  if (result.created_count === 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'TASK_BULK_CREATE_FAILED',
        message: result.failed[0]?.message || 'Gagal membuat task dari template',
        details: result,
      },
    });
  }
  return sendSuccess(res, {
    statusCode: 201,
    message: result.failed_count > 0
      ? `Sebagian tugas berhasil dibuat (${result.created_count} berhasil, ${result.failed_count} gagal)`
      : (result.created_count > 1 ? `${result.created_count} tugas berhasil dibuat` : 'Task rutin berhasil dibuat dari template'),
    data: result,
  });
});

module.exports = {
  listTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  createTaskFromTemplate,
  createTasksFromTemplateBulk,
};
