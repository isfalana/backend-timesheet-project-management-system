const { DataTypes } = require('sequelize');
const {
  TASK_STATUS,
  TASK_STATUS_LIST,
  WORK_MODE,
  WORK_MODE_LIST,
  PRIORITY,
  PRIORITY_LIST,
} = require('../constants/statuses');

module.exports = (sequelize) => {
  const Task = sequelize.define(
    'Task',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      project_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      unit_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      template_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      assignee_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      target: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      result_summary: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      work_mode: {
        type: DataTypes.ENUM(...WORK_MODE_LIST),
        allowNull: false,
        defaultValue: WORK_MODE.PROJECT,
      },
      priority: {
        type: DataTypes.ENUM(...PRIORITY_LIST),
        allowNull: false,
        defaultValue: PRIORITY.MEDIUM,
      },
      status: {
        type: DataTypes.ENUM(...TASK_STATUS_LIST),
        allowNull: false,
        defaultValue: TASK_STATUS.DRAFT,
      },
      progress_percent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        validate: {
          min: 0,
          max: 100,
        },
      },
      estimated_minutes: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      actual_minutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      start_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      deadline: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      submitted_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      approved_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      approved_by: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      revision_count: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      last_revision_note: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      reminder_note: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'tasks',
      underscored: true,
    }
  );

  return Task;
};
