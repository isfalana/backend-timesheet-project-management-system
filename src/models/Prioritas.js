const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Prioritas = sequelize.define(
    'Prioritas',
    {
      id_prioritas: {
        type: DataTypes.STRING(20),
        primaryKey: true,
        allowNull: false,
      },
      nama_prioritas: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
      },
      urutan: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
      },
      batas_sisa_hari: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      tableName: 'prioritas',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return Prioritas;
};
