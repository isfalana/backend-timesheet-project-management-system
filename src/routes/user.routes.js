const express = require('express');
const userController = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/authorize');
const { ROLES } = require('../constants/roles');
const validate = require('../middleware/validate');
const {
  listUsersSchema,
  userIdSchema,
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  userActivitySchema,
} = require('../validators/user.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', requireRoles(ROLES.ADMIN, ROLES.KEPALA_UNIT), validate(listUsersSchema), userController.listUsers);
router.get('/:id', validate(userIdSchema), userController.getUserById);
router.get('/:id/activity', validate(userActivitySchema), userController.getUserActivity);

router.post('/', requireRoles(ROLES.ADMIN), validate(createUserSchema), userController.createUser);
router.patch('/:id', requireRoles(ROLES.ADMIN), validate(updateUserSchema), userController.updateUser);
router.post('/:id/reset-password', requireRoles(ROLES.ADMIN), validate(resetPasswordSchema), userController.resetPassword);

module.exports = router;
