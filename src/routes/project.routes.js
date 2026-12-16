const express = require('express');
const projectController = require('../controllers/project.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listProjectsSchema,
  projectIdSchema,
  nextProjectCodeSchema,
  createProjectSchema,
  updateProjectSchema,
  listProjectMembersSchema,
  addProjectMemberSchema,
  updateProjectMemberSchema,
  removeProjectMemberSchema,
} = require('../validators/project.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listProjectsSchema), projectController.listProjects);
router.get(
  '/next-code',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(nextProjectCodeSchema),
  projectController.previewProjectCode
);
router.get('/:id', validate(projectIdSchema), projectController.getProjectById);
router.get(
  '/:id/members',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(listProjectMembersSchema),
  projectController.listProjectMembers
);
router.post(
  '/:id/members',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(addProjectMemberSchema),
  projectController.addProjectMember
);
router.patch(
  '/:id/members/:userId',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(updateProjectMemberSchema),
  projectController.updateProjectMember
);
router.delete(
  '/:id/members/:userId',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(removeProjectMemberSchema),
  projectController.removeProjectMember
);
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
