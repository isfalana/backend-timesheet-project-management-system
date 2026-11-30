const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const RefreshToken = sequelize.define(
    'RefreshToken',
    {
      id_session: {
        type: DataTypes.STRING(32),
        defaultValue: sequelize.literal("generate_dated_id('SESS', 'user_sessions', 'id_session')"),
        primaryKey: true,
      },
      id: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.id_session;
        },
      },
      id_nik: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      user_id: {
        type: DataTypes.VIRTUAL,
        get() {
          return this.id_nik;
        },
        set(val) {
          if (val) this.setDataValue('id_nik', val);
        },
      },
      token_hash: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      device_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      user_agent: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      ip_address: {
        type: DataTypes.STRING(45),
        allowNull: true,
      },
      expires_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      revoked_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      replaced_by_token_id: {
        type: DataTypes.STRING(32),
        allowNull: true,
      },
    },
    {
      tableName: 'user_sessions',
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return RefreshToken;
};
