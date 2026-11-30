const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ActivityTemplate = sequelize.define(
    'ActivityTemplate',
    {
      id: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('TPL', 'template_kegiatan', 'id')"),
        primaryKey: true,
      },
      unit_id: {
        type: DataTypes.STRING(20),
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
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'DAILY',
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_by: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
    },
    {
      tableName: 'template_kegiatan',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return ActivityTemplate;
};
