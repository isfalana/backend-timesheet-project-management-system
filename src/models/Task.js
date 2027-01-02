const { DataTypes } = require('sequelize');
const {
  TASK_STATUS,
  WORK_MODE,
  PRIORITY,
} = require('../constants/statuses');

module.exports = (sequelize) => {
  const Task = sequelize.define(
    'Task',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('TSK', 'task', 'id')"),
        primaryKey: true,
      },
      project_id: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      unit_id: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      id_prioritas: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'P-03',
      },
      template_id: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      assignee_id: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      created_by: {
        type: DataTypes.STRING(50),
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
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: WORK_MODE.PROJECT,
      },
      priority: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: PRIORITY.MEDIUM,
      },
      status: {
        type: DataTypes.STRING(30),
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
        allowNull: false,
        defaultValue: 0,
      },
      actual_duration_minutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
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
        type: DataTypes.DATE,
        allowNull: true,
      },
      approved_by: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      approved_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      approval_notes: {
        type: DataTypes.TEXT,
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
    },
    {
      tableName: 'task',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return Task;
};
