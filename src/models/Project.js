const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Project = sequelize.define(
    'Project',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('PRJ', 'project', 'id')"),
        primaryKey: true,
      },
      unit_id: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(180),
        allowNull: false,
      },
      code: {
        type: DataTypes.STRING(60),
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      project_type: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: 'STANDARD',
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: 'PLANNING',
      },
      start_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      end_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      target_completion_percent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 100,
      },
      current_progress_percent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      created_by: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
    },
    {
      tableName: 'project',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return Project;
};
