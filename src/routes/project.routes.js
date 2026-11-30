const express = require('express');
const projectController = require('../controllers/project.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listProjectsSchema,
  projectIdSchema,
  createProjectSchema,
  updateProjectSchema,
} = require('../validators/project.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listProjectsSchema), projectController.listProjects);
router.get('/:id', validate(projectIdSchema), projectController.getProjectById);
router.post(
  '/',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(createProjectSchema),
  projectController.createProject
);
router.patch(
  '/:id',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(updateProjectSchema),
  projectController.updateProject
);
router.delete(
  '/:id',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(projectIdSchema),
  projectController.deleteProject
);

module.exports = router;
