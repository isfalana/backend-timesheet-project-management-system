const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { dashboardSummarySchema } = require('../validators/report.validator');

const router = express.Router();

router.use(authenticate);

router.get('/summary', validate(dashboardSummarySchema), dashboardController.getSummary);

module.exports = router;
