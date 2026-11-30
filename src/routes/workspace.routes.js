const express = require('express');
const workspaceController = require('../controllers/workspace.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  workspaceIdSchema,
} = require('../validators/workspace.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', workspaceController.listWorkspaces);
router.get('/:id', validate(workspaceIdSchema), workspaceController.getWorkspaceById);
router.post('/', requireRoles(ROLES.ADMIN), validate(createWorkspaceSchema), workspaceController.createWorkspace);
router.patch('/:id', requireRoles(ROLES.ADMIN), validate(updateWorkspaceSchema), workspaceController.updateWorkspace);

module.exports = router;
