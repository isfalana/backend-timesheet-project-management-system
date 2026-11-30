const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const TaskAttachment = sequelize.define(
    'TaskAttachment',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('ATT', 'task_attachment', 'id')"),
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
      file_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      original_name: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.getDataValue('file_name');
        },
        set(val) {
          if (val) this.setDataValue('file_name', val);
        },
      },
      file_path: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      stored_name: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.getDataValue('file_path');
        },
        set(val) {
          if (val) this.setDataValue('file_path', val);
        },
      },
      file_size: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      size_bytes: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.getDataValue('file_size');
        },
        set(val) {
          if (val) this.setDataValue('file_size', val);
        },
      },
      mime_type: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      uploaded_by: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
    },
    {
      tableName: 'task_attachment',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: false,
      hooks: {
        beforeValidate: (instance) => {
          if (!instance.file_name && instance.original_name) {
            instance.file_name = instance.original_name;
          }
          if (!instance.file_path && instance.stored_name) {
            instance.file_path = instance.stored_name;
          }
          if (!instance.file_size && instance.size_bytes) {
            instance.file_size = instance.size_bytes;
          }
        },
      },
    }
  );

  return TaskAttachment;
};
