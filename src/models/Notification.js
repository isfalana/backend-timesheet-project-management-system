const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Notification = sequelize.define(
    'Notification',
    {
      id_notification: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('NTF', 'notifications', 'id_notification')"),
        primaryKey: true,
      },
      id_nik: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      id_task: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      body: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      type: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      is_read: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: 'notifications',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return Notification;
};
