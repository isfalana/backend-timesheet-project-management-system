const { DataTypes } = require('sequelize');
const { WORKLOG_APPROVAL_STATUS, WORKLOG_APPROVAL_STATUS_LIST } = require('../constants/statuses');

module.exports = (sequelize) => {
  const Worklog = sequelize.define(
    'Worklog',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      task_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      user_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      unit_id: {
        type: DataTypes.UUID,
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
        type: DataTypes.ENUM(...WORKLOG_APPROVAL_STATUS_LIST),
        allowNull: false,
        defaultValue: WORKLOG_APPROVAL_STATUS.RECORDED,
      },
      review_note: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      reviewed_by: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      reviewed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'worklogs',
      underscored: true,
    }
  );

  return Worklog;
};
