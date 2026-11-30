const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ProgressHistory = sequelize.define(
    'ProgressHistory',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('HIST', 'task_history', 'id')"),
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
      actor_id: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      activity_type: {
        type: DataTypes.STRING(60),
        allowNull: false,
        defaultValue: 'PROGRESS_UPDATE',
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      note: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.getDataValue('description');
        },
        set(val) {
          if (val) this.setDataValue('description', val);
        },
      },
      previous_status: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      new_status: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      previous_progress: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      new_progress: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      old_value: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      new_value: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      metadata: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
    },
    {
      tableName: 'task_history',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: false,
      hooks: {
        beforeValidate: (instance) => {
          if (!instance.description && instance.note) {
            instance.description = instance.note;
          }
          if (!instance.description) {
            instance.description = 'Pembaruan progres task';
          }
          if (!instance.activity_type) {
            instance.activity_type = 'PROGRESS_UPDATE';
          }
        },
      },
    }
  );

  return ProgressHistory;
};
