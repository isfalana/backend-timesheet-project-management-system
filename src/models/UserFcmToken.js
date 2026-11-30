const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const UserFcmToken = sequelize.define(
    'UserFcmToken',
    {
      id_fcm: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('FCM', 'user_fcm_tokens', 'id_fcm')"),
        primaryKey: true,
      },
      id_nik: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      fcm_token: {
        type: DataTypes.TEXT,
        allowNull: false,
        unique: true,
      },
      device_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      platform: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      last_used_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'user_fcm_tokens',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return UserFcmToken;
};
