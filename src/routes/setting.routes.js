const express = require('express');
const settingController = require('../controllers/setting.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  updateWorkHoursPolicySchema,
  updateRolePermissionsSchema,
} = require('../validators/setting.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', settingController.getAllSettings);
router.patch(
  '/work-hours-policy',
  requireRoles(ROLES.ADMIN),
  validate(updateWorkHoursPolicySchema),
  settingController.updateWorkHoursPolicy
);
router.patch(
  '/role-permissions',
  requireRoles(ROLES.ADMIN),
  validate(updateRolePermissionsSchema),
  settingController.updateRolePermissions
);

module.exports = router;
