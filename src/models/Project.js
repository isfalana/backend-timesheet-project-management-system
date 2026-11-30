const { DataTypes } = require('sequelize');
const {
  PROJECT_STATUS,
  PROJECT_STATUS_LIST,
  WORK_MODE,
  WORK_MODE_LIST,
} = require('../constants/statuses');

module.exports = (sequelize) => {
  const Project = sequelize.define(
    'Project',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      unit_id: {
        type: DataTypes.UUID,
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
        type: DataTypes.ENUM(...WORK_MODE_LIST),
        allowNull: false,
        defaultValue: WORK_MODE.PROJECT,
      },
      target: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      start_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      deadline: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM(...PROJECT_STATUS_LIST),
        allowNull: false,
        defaultValue: PROJECT_STATUS.ACTIVE,
      },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
      },
    },
    {
      tableName: 'projects',
      underscored: true,
    }
  );

  return Project;
};
