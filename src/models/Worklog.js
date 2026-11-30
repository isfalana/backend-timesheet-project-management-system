const { DataTypes } = require('sequelize');
const { WORKLOG_APPROVAL_STATUS } = require('../constants/statuses');

module.exports = (sequelize) => {
  const Worklog = sequelize.define(
    'Worklog',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('WL', 'worklog', 'id')"),
        primaryKey: true,
      },
      task_id: {
        type: DataTypes.STRING(32),
        allowNull: false,
      },
      user_id: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      unit_id: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      work_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      duration_minutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          min: 1,
          max: 1440,
        },
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      progress_percent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          min: 0,
          max: 100,
        },
      },
      obstacles: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      next_reminder: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      approval_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: WORKLOG_APPROVAL_STATUS.RECORDED,
      },
      review_note: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      reviewed_by: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      reviewed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'worklog',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return Worklog;
};
