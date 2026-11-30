const express = require('express');
const reportController = require('../controllers/report.controller');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { reportFilterSchema, reportExportSchema } = require('../validators/report.validator');

const router = express.Router();

router.use(authenticate);

router.get('/tasks', validate(reportFilterSchema), reportController.getTasksReport);
router.get('/worklogs', validate(reportFilterSchema), reportController.getWorklogsReport);
router.get('/worklog-completeness', validate(reportFilterSchema), reportController.getWorklogCompletenessReport);
router.get('/export', validate(reportExportSchema), reportController.exportReport);

module.exports = router;
