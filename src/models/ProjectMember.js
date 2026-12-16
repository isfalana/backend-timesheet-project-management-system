const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ProjectMember = sequelize.define(
    'ProjectMember',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('PMB', 'project_members', 'id')"),
        primaryKey: true,
      },
      project_id: {
        type: DataTypes.STRING(32),
        allowNull: false,
      },
      user_id: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      membership_role: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'CONTRIBUTOR',
      },
      created_by: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
    },
    {
      tableName: 'project_members',
      underscored: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          unique: true,
          fields: ['project_id', 'user_id'],
          name: 'uq_project_members_project_user',
        },
      ],
    }
  );

  return ProjectMember;
};
