'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    // Safety check: jangan lanjut jika ada duplicate code non-null.
    // Termasuk row soft-deleted karena generator kode juga mempertimbangkan paranoid:false.
    const [duplicates] = await queryInterface.sequelize.query(`
      SELECT code, COUNT(*)::int AS total
      FROM project
      WHERE code IS NOT NULL
      GROUP BY code
      HAVING COUNT(*) > 1
      ORDER BY total DESC, code ASC
      LIMIT 20
    `);

    if (duplicates.length > 0) {
      const sample = duplicates.map((r) => `${r.code} (${r.total})`).join(', ');
      throw new Error(
        'Migrasi dibatalkan: ditemukan kode project duplikat. ' +
          'Perbaiki/putuskan data secara manual sebelum menambah unique constraint. ' +
          `Contoh: ${sample}`
      );
    }

    // PostgreSQL unique index mengizinkan banyak NULL, sehingga aman untuk code yang nullable.
    await queryInterface.addIndex('project', ['code'], {
      name: 'uq_project_code',
      unique: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('project', 'uq_project_code');
  },
};
