const express = require('express');
const unitController = require('../controllers/unit.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listUnitsSchema,
  unitIdSchema,
  createUnitSchema,
  updateUnitSchema,
  assignUnitHeadSchema,
  manageUnitMembersSchema,
} = require('../validators/unit.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listUnitsSchema), unitController.listUnits);
router.get('/:id', validate(unitIdSchema), unitController.getUnitById);
router.post('/', requireRoles(ROLES.ADMIN), validate(createUnitSchema), unitController.createUnit);
router.patch('/:id', requireRoles(ROLES.ADMIN), validate(updateUnitSchema), unitController.updateUnit);
router.patch('/:id/head', requireRoles(ROLES.ADMIN), validate(assignUnitHeadSchema), unitController.assignHead);
router.post('/:id/members', requireRoles(ROLES.ADMIN), validate(manageUnitMembersSchema), unitController.assignMembers);

module.exports = router;
