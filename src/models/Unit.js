const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Unit = sequelize.define(
    'Unit',
    {
      id_unit: {
        type: DataTypes.STRING(20),
        primaryKey: true,
        allowNull: false,
        defaultValue: sequelize.literal("generate_prefixed_id('UNIT-', 'seq_unit_id')"),
      },
      workspace_id: {
        type: DataTypes.STRING(32),
        allowNull: false,
      },
      nik_karyawan: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      nama_unit: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      code_prefix: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
    },
    {
      tableName: 'unit',
      underscored: true,
      paranoid: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      deletedAt: 'deleted_at',
    }
  );

  return Unit;
};
