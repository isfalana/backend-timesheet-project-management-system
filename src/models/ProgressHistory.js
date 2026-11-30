const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ProgressHistory = sequelize.define(
    'ProgressHistory',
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
      worklog_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      actor_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      previous_status: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      new_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
      },
      previous_progress: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      new_progress: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      note: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'progress_histories',
      underscored: true,
      updatedAt: false,
    }
  );

  return ProgressHistory;
};
