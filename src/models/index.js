const sequelize = require('../config/sequelize');

const Workspace = require('./Workspace')(sequelize);
const Unit = require('./Unit')(sequelize);
const User = require('./User')(sequelize);
const RefreshToken = require('./RefreshToken')(sequelize);
const ActivityTemplate = require('./ActivityTemplate')(sequelize);
const Project = require('./Project')(sequelize);
const Task = require('./Task')(sequelize);
const Subtask = require('./Subtask')(sequelize);
const Worklog = require('./Worklog')(sequelize);
const ProgressHistory = require('./ProgressHistory')(sequelize);
const TaskComment = require('./TaskComment')(sequelize);
const TaskAttachment = require('./TaskAttachment')(sequelize);
const SystemSetting = require('./SystemSetting')(sequelize);
const ActivityLog = require('./ActivityLog')(sequelize);

// Workspace <-> Unit
Workspace.hasMany(Unit, { foreignKey: 'workspace_id', as: 'units' });
Unit.belongsTo(Workspace, { foreignKey: 'workspace_id', as: 'workspace' });

// Unit <-> User (members & headUser)
Unit.hasMany(User, { foreignKey: 'unit_id', as: 'members' });
User.belongsTo(Unit, { foreignKey: 'unit_id', as: 'unit' });
Unit.belongsTo(User, { foreignKey: 'head_user_id', as: 'headUser' });

// User <-> RefreshToken
User.hasMany(RefreshToken, { foreignKey: 'user_id', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// ActivityTemplate <-> Unit / User
Unit.hasMany(ActivityTemplate, { foreignKey: 'unit_id', as: 'templates' });
ActivityTemplate.belongsTo(Unit, { foreignKey: 'unit_id', as: 'unit' });
ActivityTemplate.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// Project <-> Unit / User
Unit.hasMany(Project, { foreignKey: 'unit_id', as: 'projects' });
Project.belongsTo(Unit, { foreignKey: 'unit_id', as: 'unit' });
Project.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// Task <-> Project / Unit / ActivityTemplate / User
Project.hasMany(Task, { foreignKey: 'project_id', as: 'tasks' });
Task.belongsTo(Project, { foreignKey: 'project_id', as: 'project' });
Unit.hasMany(Task, { foreignKey: 'unit_id', as: 'tasks' });
Task.belongsTo(Unit, { foreignKey: 'unit_id', as: 'unit' });
Task.belongsTo(ActivityTemplate, { foreignKey: 'template_id', as: 'template' });
User.hasMany(Task, { foreignKey: 'assignee_id', as: 'assignedTasks' });
Task.belongsTo(User, { foreignKey: 'assignee_id', as: 'assignee' });
Task.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Task.belongsTo(User, { foreignKey: 'approved_by', as: 'approver' });

// Task <-> Subtask
Task.hasMany(Subtask, { foreignKey: 'task_id', as: 'subtasks' });
Subtask.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
Subtask.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Subtask.belongsTo(User, { foreignKey: 'completed_by', as: 'completer' });

// Worklog <-> Task / User / Unit
Task.hasMany(Worklog, { foreignKey: 'task_id', as: 'worklogs' });
Worklog.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
User.hasMany(Worklog, { foreignKey: 'user_id', as: 'worklogs' });
Worklog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Worklog.belongsTo(Unit, { foreignKey: 'unit_id', as: 'unit' });
Worklog.belongsTo(User, { foreignKey: 'reviewed_by', as: 'reviewer' });

// ProgressHistory <-> Task / Worklog / User
Task.hasMany(ProgressHistory, { foreignKey: 'task_id', as: 'progressHistories' });
ProgressHistory.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
ProgressHistory.belongsTo(Worklog, { foreignKey: 'worklog_id', as: 'worklog' });
ProgressHistory.belongsTo(User, { foreignKey: 'actor_id', as: 'actor' });

// TaskComment <-> Task / User
Task.hasMany(TaskComment, { foreignKey: 'task_id', as: 'comments' });
TaskComment.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
TaskComment.belongsTo(User, { foreignKey: 'user_id', as: 'author' });

// TaskAttachment <-> Task / Worklog / User
Task.hasMany(TaskAttachment, { foreignKey: 'task_id', as: 'attachments' });
TaskAttachment.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
Worklog.hasMany(TaskAttachment, { foreignKey: 'worklog_id', as: 'attachments' });
TaskAttachment.belongsTo(Worklog, { foreignKey: 'worklog_id', as: 'worklog' });
TaskAttachment.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploader' });

// SystemSetting / ActivityLog
SystemSetting.belongsTo(User, { foreignKey: 'updated_by', as: 'updater' });
ActivityLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

module.exports = {
  sequelize,
  Workspace,
  Unit,
  User,
  RefreshToken,
  ActivityTemplate,
  Project,
  Task,
  Subtask,
  Worklog,
  ProgressHistory,
  TaskComment,
  TaskAttachment,
  SystemSetting,
  ActivityLog,
};
