const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DailySubtaskCheck = sequelize.define(
    'DailySubtaskCheck',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('DSC', 'daily_subtask_check', 'id')"),
        primaryKey: true,
      },
      task_id: {
        type: DataTypes.STRING(32),
        allowNull: false,
      },
      worklog_id: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      user_id: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      work_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      template_subtask_id: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      is_completed: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      is_carry_over: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      carry_from_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      sort_order: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      completed_by: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      completed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'daily_subtask_check',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return DailySubtaskCheck;
};
