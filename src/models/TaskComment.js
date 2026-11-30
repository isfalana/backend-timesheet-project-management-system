const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const TaskComment = sequelize.define(
    'TaskComment',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('CMT', 'task_comment', 'id')"),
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
      comment: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      content: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.getDataValue('comment');
        },
        set(val) {
          if (val) this.setDataValue('comment', val);
        },
      },
      comment_type: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.is_revision_note ? 'REVISION' : 'NOTE';
        },
        set(val) {
          this.setDataValue('is_revision_note', val === 'REVISION');
        },
      },
      is_revision_note: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: 'task_comment',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
      hooks: {
        beforeValidate: (instance) => {
          if (!instance.comment && instance.content) {
            instance.comment = instance.content;
          }
        },
      },
    }
  );

  return TaskComment;
};
