const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const workspaceRoutes = require('./workspace.routes');
const roleRoutes = require('./role.routes');
const unitRoutes = require('./unit.routes');
const userRoutes = require('./user.routes');
const templateRoutes = require('./template.routes');
const projectRoutes = require('./project.routes');
const taskRoutes = require('./task.routes');
const worklogRoutes = require('./worklog.routes');
const dashboardRoutes = require('./dashboard.routes');
const reportRoutes = require('./report.routes');
const settingRoutes = require('./setting.routes');
const prioritasRoutes = require('./prioritas.routes');
const notificationRoutes = require('./notification.routes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/roles', roleRoutes);
router.use('/units', unitRoutes);
router.use('/users', userRoutes);
router.use('/templates', templateRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/worklogs', worklogRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/reports', reportRoutes);
router.use('/settings', settingRoutes);
router.use('/prioritas', prioritasRoutes);
router.use('/notifications', notificationRoutes);

module.exports = router;
