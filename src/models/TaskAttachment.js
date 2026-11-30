const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const TaskAttachment = sequelize.define(
    'TaskAttachment',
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
      uploaded_by: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      original_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      stored_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      mime_type: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      size_bytes: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      tableName: 'task_attachments',
      underscored: true,
    }
  );

  return TaskAttachment;
};
