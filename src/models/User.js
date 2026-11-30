const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const User = sequelize.define(
    'User',
    {
      id_nik: {
        type: DataTypes.STRING(50),
        primaryKey: true,
        allowNull: false,
      },
      id_unit: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      id_role: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      nama_karyawan: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      password: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      last_login: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'users',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
      defaultScope: {
        attributes: { exclude: ['password'] },
      },
      scopes: {
        withPassword: {
          attributes: { include: ['password'] },
        },
      },
    }
  );

  User.prototype.toSafeJSON = function toSafeJSON() {
    const plain = this.get({ plain: true });
    delete plain.password;
    return plain;
  };

  return User;
};
