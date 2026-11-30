const { DataTypes } = require('sequelize');
const { COMMENT_TYPE, COMMENT_TYPE_LIST } = require('../constants/statuses');

module.exports = (sequelize) => {
  const TaskComment = sequelize.define(
    'TaskComment',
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
      comment_type: {
        type: DataTypes.ENUM(...COMMENT_TYPE_LIST),
        allowNull: false,
        defaultValue: COMMENT_TYPE.NOTE,
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
    },
    {
      tableName: 'task_comments',
      underscored: true,
    }
  );

  return TaskComment;
};
