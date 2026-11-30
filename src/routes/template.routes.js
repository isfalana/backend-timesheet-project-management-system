const express = require('express');
const templateController = require('../controllers/template.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listTemplatesSchema,
  templateIdSchema,
  createTemplateSchema,
  updateTemplateSchema,
  createTaskFromTemplateSchema,
} = require('../validators/template.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listTemplatesSchema), templateController.listTemplates);
router.get('/:id', validate(templateIdSchema), templateController.getTemplateById);
router.post(
  '/',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(createTemplateSchema),
  templateController.createTemplate
);
router.patch(
  '/:id',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(updateTemplateSchema),
  templateController.updateTemplate
);
router.delete(
  '/:id',
  requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT),
  validate(templateIdSchema),
  templateController.deleteTemplate
);
router.post(
  '/:id/create-task',
  validate(createTaskFromTemplateSchema),
  templateController.createTaskFromTemplate
);

module.exports = router;
