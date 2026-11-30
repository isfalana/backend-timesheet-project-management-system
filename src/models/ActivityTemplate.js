const { DataTypes } = require('sequelize');
const { TEMPLATE_FREQUENCY_LIST, TEMPLATE_FREQUENCY } = require('../constants/statuses');

module.exports = (sequelize) => {
  const ActivityTemplate = sequelize.define(
    'ActivityTemplate',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      unit_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      default_target: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      default_duration_minutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 60,
      },
      frequency: {
        type: DataTypes.ENUM(...TEMPLATE_FREQUENCY_LIST),
        allowNull: false,
        defaultValue: TEMPLATE_FREQUENCY.DAILY,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_by: {
        type: DataTypes.UUID,
        allowNull: false,
      },
    },
    {
      tableName: 'activity_templates',
      underscored: true,
    }
  );

  return ActivityTemplate;
};
