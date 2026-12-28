const express = require('express');
const taskController = require('../controllers/task.controller');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { uploadAttachment } = require('../middleware/upload');
const {
  listTasksSchema,
  taskIdSchema,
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
} = require('../validators/task.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listTasksSchema), taskController.listTasks);
router.get('/revisions', validate(listTasksSchema), taskController.listRevisionTasks);
router.post('/', validate(createTaskSchema), taskController.createTask);
router.post('/bulk', validate(createTasksBulkSchema), taskController.createTasksBulk);

router.get('/:id', validate(taskIdSchema), taskController.getTaskById);
router.patch('/:id', validate(updateTaskSchema), taskController.updateTask);
router.patch('/:id/status', validate(changeTaskStatusSchema), taskController.changeTaskStatus);
router.delete('/:id', validate(taskIdSchema), taskController.deleteTask);
router.get('/:id/progress-history', validate(taskIdSchema), taskController.getProgressHistory);

// Subtasks
router.post('/:id/subtasks', validate(createSubtaskSchema), taskController.addSubtask);
router.patch('/:id/subtasks/:subtaskId', validate(updateSubtaskSchema), taskController.updateSubtask);
router.delete('/:id/subtasks/:subtaskId', validate(deleteSubtaskSchema), taskController.deleteSubtask);

// Checklist harian (project rutin + carry-over)
router.get('/:id/daily-checklist', validate(dailyChecklistQuerySchema), taskController.getDailyChecklist);
router.patch(
  '/:id/daily-checklist/:checkId',
  validate(updateDailyChecklistSchema),
  taskController.updateDailySubtaskCheck
);

// Comments & Notes
router.post('/:id/comments', validate(createCommentSchema), taskController.addComment);

// Attachments
router.post(
  '/:id/attachments',
  uploadAttachment.single('file'),
  validate(uploadAttachmentSchema),
  taskController.uploadAttachment
);
router.get(
  '/:id/attachments/:attachmentId/download',
  validate(attachmentParamSchema),
  taskController.downloadAttachment
);
router.delete(
  '/:id/attachments/:attachmentId',
  validate(attachmentParamSchema),
  taskController.deleteAttachment
);

module.exports = router;
