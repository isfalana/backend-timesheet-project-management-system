'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Normalisasi nilai legacy Project agar konsisten dengan enum backend.
    await queryInterface.sequelize.query(`
      UPDATE project
      SET project_type = 'PROJECT'
      WHERE project_type IN ('PROJECT_BASED', 'STANDARD')
    `);

    await queryInterface.sequelize.query(`
      UPDATE project
      SET status = 'ACTIVE'
      WHERE status = 'IN_PROGRESS'
    `);

    // Default baru untuk instalasi/database yang sudah berjalan.
    await queryInterface.changeColumn('project', 'project_type', {
      type: Sequelize.STRING(50),
      allowNull: false,
      defaultValue: 'PROJECT',
    });
  },

  async down(queryInterface, Sequelize) {
    // Kembalikan default lama. Nilai data tidak dikembalikan karena
    // konversi legacy bersifat normalisasi satu arah.
    await queryInterface.changeColumn('project', 'project_type', {
      type: Sequelize.STRING(50),
      allowNull: false,
      defaultValue: 'STANDARD',
    });
  },
};
