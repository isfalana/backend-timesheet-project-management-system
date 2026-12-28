const sequelize = require('../config/sequelize');

const Workspace = require('./Workspace')(sequelize);
const Role = require('./Role')(sequelize);
const Unit = require('./Unit')(sequelize);
const User = require('./User')(sequelize);
const RefreshToken = require('./RefreshToken')(sequelize);
const UserFcmToken = require('./UserFcmToken')(sequelize);
const Prioritas = require('./Prioritas')(sequelize);
const Notification = require('./Notification')(sequelize);
const ActivityTemplate = require('./ActivityTemplate')(sequelize);
const Project = require('./Project')(sequelize);
const ProjectMember = require('./ProjectMember')(sequelize);
const Task = require('./Task')(sequelize);
const Subtask = require('./Subtask')(sequelize);
const DailySubtaskCheck = require('./DailySubtaskCheck')(sequelize);
const Worklog = require('./Worklog')(sequelize);
const ProgressHistory = require('./ProgressHistory')(sequelize);
const TaskComment = require('./TaskComment')(sequelize);
const TaskAttachment = require('./TaskAttachment')(sequelize);
const SystemSetting = require('./SystemSetting')(sequelize);
const ActivityLog = require('./ActivityLog')(sequelize);

// Workspace <-> Unit
Workspace.hasMany(Unit, { foreignKey: 'workspace_id', as: 'units' });
Unit.belongsTo(Workspace, { foreignKey: 'workspace_id', as: 'workspace' });

// Role <-> User
Role.hasMany(User, { foreignKey: 'id_role', sourceKey: 'id_role', as: 'users' });
User.belongsTo(Role, { foreignKey: 'id_role', targetKey: 'id_role', as: 'role' });

// Unit <-> User (members & headUser via nik_karyawan)
Unit.hasMany(User, { foreignKey: 'id_unit', sourceKey: 'id_unit', as: 'members' });
User.belongsTo(Unit, { foreignKey: 'id_unit', targetKey: 'id_unit', as: 'unit' });
Unit.belongsTo(User, { foreignKey: 'nik_karyawan', targetKey: 'id_nik', as: 'headUser' });

// User <-> RefreshToken (UserSession)
User.hasMany(RefreshToken, { foreignKey: 'id_nik', sourceKey: 'id_nik', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'id_nik', targetKey: 'id_nik', as: 'user' });

// User <-> UserFcmToken
User.hasMany(UserFcmToken, { foreignKey: 'id_nik', sourceKey: 'id_nik', as: 'fcmTokens' });
UserFcmToken.belongsTo(User, { foreignKey: 'id_nik', targetKey: 'id_nik', as: 'user' });

// User <-> Notification
User.hasMany(Notification, { foreignKey: 'id_nik', sourceKey: 'id_nik', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'id_nik', targetKey: 'id_nik', as: 'user' });

// Prioritas <-> Task
Prioritas.hasMany(Task, { foreignKey: 'id_prioritas', sourceKey: 'id_prioritas', as: 'tasks' });
Task.belongsTo(Prioritas, { foreignKey: 'id_prioritas', targetKey: 'id_prioritas', as: 'prioritasDetail' });

// ActivityTemplate <-> Unit / User
Unit.hasMany(ActivityTemplate, { foreignKey: 'unit_id', sourceKey: 'id_unit', as: 'templates' });
ActivityTemplate.belongsTo(Unit, { foreignKey: 'unit_id', targetKey: 'id_unit', as: 'unit' });
ActivityTemplate.belongsTo(User, { foreignKey: 'created_by', targetKey: 'id_nik', as: 'creator' });

// Project <-> Unit / User
Unit.hasMany(Project, { foreignKey: 'unit_id', sourceKey: 'id_unit', as: 'projects' });
Project.belongsTo(Unit, { foreignKey: 'unit_id', targetKey: 'id_unit', as: 'unit' });
Project.belongsTo(User, { foreignKey: 'created_by', targetKey: 'id_nik', as: 'creator' });

// Project <-> ProjectMember <-> User
Project.hasMany(ProjectMember, { foreignKey: 'project_id', as: 'projectMembers' });
ProjectMember.belongsTo(Project, { foreignKey: 'project_id', as: 'project' });
User.hasMany(ProjectMember, { foreignKey: 'user_id', sourceKey: 'id_nik', as: 'projectMemberships' });
ProjectMember.belongsTo(User, { foreignKey: 'user_id', targetKey: 'id_nik', as: 'user' });
ProjectMember.belongsTo(User, { foreignKey: 'created_by', targetKey: 'id_nik', as: 'creator' });

// Task <-> Project / Unit / ActivityTemplate / User / Notification
Project.hasMany(Task, { foreignKey: 'project_id', as: 'tasks' });
Task.belongsTo(Project, { foreignKey: 'project_id', as: 'project' });
Unit.hasMany(Task, { foreignKey: 'unit_id', sourceKey: 'id_unit', as: 'tasks' });
Task.belongsTo(Unit, { foreignKey: 'unit_id', targetKey: 'id_unit', as: 'unit' });
Task.belongsTo(ActivityTemplate, { foreignKey: 'template_id', as: 'template' });
User.hasMany(Task, { foreignKey: 'assignee_id', sourceKey: 'id_nik', as: 'assignedTasks' });
Task.belongsTo(User, { foreignKey: 'assignee_id', targetKey: 'id_nik', as: 'assignee' });
Task.belongsTo(User, { foreignKey: 'created_by', targetKey: 'id_nik', as: 'creator' });
Task.belongsTo(User, { foreignKey: 'approved_by', targetKey: 'id_nik', as: 'approver' });
Task.hasMany(Notification, { foreignKey: 'id_task', as: 'notifications' });
Notification.belongsTo(Task, { foreignKey: 'id_task', as: 'task' });

// Task <-> Subtask
Task.hasMany(Subtask, { foreignKey: 'task_id', as: 'subtasks' });
Subtask.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
Subtask.belongsTo(User, { foreignKey: 'created_by', targetKey: 'id_nik', as: 'creator' });
Subtask.belongsTo(User, { foreignKey: 'completed_by', targetKey: 'id_nik', as: 'completer' });

// Daily checklist (opsi B: checklist harian + carry-over untuk task rutin)
Task.hasMany(DailySubtaskCheck, { foreignKey: 'task_id', as: 'dailyChecks' });
DailySubtaskCheck.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
Subtask.hasMany(DailySubtaskCheck, { foreignKey: 'template_subtask_id', as: 'dailyChecks' });
DailySubtaskCheck.belongsTo(Subtask, { foreignKey: 'template_subtask_id', as: 'templateSubtask' });
Worklog.hasMany(DailySubtaskCheck, { foreignKey: 'worklog_id', as: 'dailyChecks' });
DailySubtaskCheck.belongsTo(Worklog, { foreignKey: 'worklog_id', as: 'worklog' });

// Worklog <-> Task / User / Unit
Task.hasMany(Worklog, { foreignKey: 'task_id', as: 'worklogs' });
Worklog.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
User.hasMany(Worklog, { foreignKey: 'user_id', sourceKey: 'id_nik', as: 'worklogs' });
Worklog.belongsTo(User, { foreignKey: 'user_id', targetKey: 'id_nik', as: 'user' });
Worklog.belongsTo(Unit, { foreignKey: 'unit_id', targetKey: 'id_unit', as: 'unit' });
Worklog.belongsTo(User, { foreignKey: 'reviewed_by', targetKey: 'id_nik', as: 'reviewer' });

// ProgressHistory <-> Task / Worklog / User
Task.hasMany(ProgressHistory, { foreignKey: 'task_id', as: 'progressHistories' });
ProgressHistory.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
ProgressHistory.belongsTo(Worklog, { foreignKey: 'worklog_id', as: 'worklog' });
ProgressHistory.belongsTo(User, { foreignKey: 'actor_id', targetKey: 'id_nik', as: 'actor' });

// TaskComment <-> Task / User
Task.hasMany(TaskComment, { foreignKey: 'task_id', as: 'comments' });
TaskComment.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
TaskComment.belongsTo(User, { foreignKey: 'user_id', targetKey: 'id_nik', as: 'author' });

// TaskAttachment <-> Task / Worklog / User
Task.hasMany(TaskAttachment, { foreignKey: 'task_id', as: 'attachments' });
TaskAttachment.belongsTo(Task, { foreignKey: 'task_id', as: 'task' });
Worklog.hasMany(TaskAttachment, { foreignKey: 'worklog_id', as: 'attachments' });
TaskAttachment.belongsTo(Worklog, { foreignKey: 'worklog_id', as: 'worklog' });
TaskAttachment.belongsTo(User, { foreignKey: 'uploaded_by', targetKey: 'id_nik', as: 'uploader' });

// SystemSetting / ActivityLog
SystemSetting.belongsTo(User, { foreignKey: 'updated_by', targetKey: 'id_nik', as: 'updater' });
ActivityLog.belongsTo(User, { foreignKey: 'user_id', targetKey: 'id_nik', as: 'user' });

module.exports = {
  sequelize,
  Workspace,
  Role,
  Unit,
  User,
  RefreshToken,
  UserFcmToken,
  Prioritas,
  Notification,
  ActivityTemplate,
  Project,
  ProjectMember,
  Task,
  Subtask,
  DailySubtaskCheck,
  Worklog,
  ProgressHistory,
  TaskComment,
  TaskAttachment,
  SystemSetting,
  ActivityLog,
};
