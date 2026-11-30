const express = require('express');
const worklogController = require('../controllers/worklog.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listWorklogsSchema,
  worklogIdSchema,
  createWorklogSchema,
  updateWorklogSchema,
  reviewWorklogSchema,
} = require('../validators/worklog.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listWorklogsSchema), worklogController.listWorklogs);
router.get('/:id', validate(worklogIdSchema), worklogController.getWorklogById);
router.post('/', validate(createWorklogSchema), worklogController.createWorklog);
router.patch('/:id', validate(updateWorklogSchema), worklogController.updateWorklog);
router.delete('/:id', validate(worklogIdSchema), worklogController.deleteWorklog);
router.patch(
  '/:id/review',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(reviewWorklogSchema),
  worklogController.reviewWorklog
);

module.exports = router;
