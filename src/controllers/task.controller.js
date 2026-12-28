const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const taskService = require('../services/task.service');

const listTasks = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.listTasks(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const listRevisionTasks = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.getRevisionTasks(req.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.params.id, req.user);
  return sendSuccess(res, { data: task });
});

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.body, req.user, req.ip);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task berhasil dibuat',
    data: task,
  });
});

const createTasksBulk = asyncHandler(async (req, res) => {
  const result = await taskService.createTasksBulk(req.body, req.user, req.ip);
  if (result.created_count === 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'TASK_BULK_CREATE_FAILED',
        message: result.failed[0]?.message || 'Gagal membuat task',
        details: result,
      },
    });
  }
  return sendSuccess(res, {
    statusCode: 201,
    message: result.failed_count > 0
      ? `Sebagian tugas berhasil dibuat (${result.created_count} berhasil, ${result.failed_count} gagal)`
      : (result.created_count > 1 ? `${result.created_count} tugas berhasil dibuat` : 'Task berhasil dibuat'),
    data: result,
  });
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Task berhasil diperbarui',
    data: task,
  });
});

const changeTaskStatus = asyncHandler(async (req, res) => {
  const task = await taskService.changeTaskStatus(req.params.id, req.body, req.user, req.ip);
  return sendSuccess(res, {
    message: `Status task berhasil diubah menjadi ${task.status}`,
    data: task,
  });
});

const deleteTask = asyncHandler(async (req, res) => {
  await taskService.deleteTask(req.params.id, req.user, req.ip);
  return sendSuccess(res, {
    message: 'Task berhasil dihapus',
  });
});

const getProgressHistory = asyncHandler(async (req, res) => {
  const history = await taskService.getProgressHistory(req.params.id, req.user);
  return sendSuccess(res, { data: history });
});

const addSubtask = asyncHandler(async (req, res) => {
  const subtask = await taskService.addSubtask(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Subtask berhasil ditambahkan',
    data: subtask,
  });
});

const updateSubtask = asyncHandler(async (req, res) => {
  const subtask = await taskService.updateSubtask(req.params.id, req.params.subtaskId, req.body, req.user);
  return sendSuccess(res, {
    message: 'Subtask berhasil diperbarui',
    data: subtask,
  });
});

const deleteSubtask = asyncHandler(async (req, res) => {
  await taskService.deleteSubtask(req.params.id, req.params.subtaskId, req.user);
  return sendSuccess(res, {
    message: 'Subtask berhasil dihapus',
  });
});

const getDailyChecklist = asyncHandler(async (req, res) => {
  const result = await taskService.getDailyChecklist(req.params.id, req.query, req.user);
  return sendSuccess(res, { data: result });
});

const updateDailySubtaskCheck = asyncHandler(async (req, res) => {
  const check = await taskService.updateDailySubtaskCheck(
    req.params.id,
    req.params.checkId,
    req.body,
    req.user
  );
  return sendSuccess(res, {
    message: 'Checklist harian berhasil diperbarui',
    data: check,
  });
});

const addComment = asyncHandler(async (req, res) => {
  const comment = await taskService.addComment(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Catatan berhasil ditambahkan',
    data: comment,
  });
});

const uploadAttachment = asyncHandler(async (req, res) => {
  const attachment = await taskService.addAttachment(
    req.params.id,
    req.file,
    req.body?.worklog_id || null,
    req.user
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Lampiran berhasil diunggah',
    data: attachment,
  });
});

const downloadAttachment = asyncHandler(async (req, res) => {
  const { attachment, filePath } = await taskService.getAttachmentForDownload(
    req.params.id,
    req.params.attachmentId,
    req.user
  );
  return res.download(filePath, attachment.original_name);
});

const deleteAttachment = asyncHandler(async (req, res) => {
  await taskService.deleteAttachment(req.params.id, req.params.attachmentId, req.user);
  return sendSuccess(res, {
    message: 'Lampiran berhasil dihapus',
  });
});

module.exports = {
  listTasks,
  listRevisionTasks,
  getTaskById,
  createTask,
  createTasksBulk,
  updateTask,
  changeTaskStatus,
  deleteTask,
  getProgressHistory,
  addSubtask,
  updateSubtask,
  deleteSubtask,
  getDailyChecklist,
  updateDailySubtaskCheck,
  addComment,
  uploadAttachment,
  downloadAttachment,
  deleteAttachment,
};
