const express = require('express');
const roleController = require('../controllers/role.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listRolesSchema,
  roleIdSchema,
  createRoleSchema,
  updateRoleSchema,
} = require('../validators/role.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listRolesSchema), roleController.listRoles);
router.get('/:id', validate(roleIdSchema), roleController.getRoleById);
router.post('/', requireRoles(ROLES.ADMIN), validate(createRoleSchema), roleController.createRole);
router.patch('/:id', requireRoles(ROLES.ADMIN), validate(updateRoleSchema), roleController.updateRole);
router.delete('/:id', requireRoles(ROLES.ADMIN), validate(roleIdSchema), roleController.deleteRole);

module.exports = router;
