'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('project_members', {
      id: {
        type: Sequelize.STRING(32),
        allowNull: false,
        primaryKey: true,
        defaultValue: Sequelize.literal("generate_dated_id('PMB', 'project_members', 'id')"),
      },
      project_id: {
        type: Sequelize.STRING(32),
        allowNull: false,
        references: { model: 'project', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: { model: 'users', key: 'id_nik' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      membership_role: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'CONTRIBUTOR',
      },
      created_by: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: { model: 'users', key: 'id_nik' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addConstraint('project_members', {
      fields: ['project_id', 'user_id'],
      type: 'unique',
      name: 'uq_project_members_project_user',
    });

    await queryInterface.addIndex('project_members', ['project_id'], {
      name: 'idx_project_members_project_id',
    });
    await queryInterface.addIndex('project_members', ['user_id'], {
      name: 'idx_project_members_user_id',
    });

    // Backfill aman:
    // - assignee task => CONTRIBUTOR
    // - task.created_by jika STAFF => CONTRIBUTOR
    // - project.created_by jika STAFF => CONTRIBUTOR
    // Hanya untuk user aktif, masih di unit yang sama dengan project.
    // Tidak memberi akses ke seluruh anggota unit.
    await queryInterface.sequelize.query(`
      INSERT INTO project_members (id, project_id, user_id, membership_role, created_by, created_at, updated_at)
      SELECT
        generate_dated_id('PMB', 'project_members', 'id'),
        src.project_id,
        src.user_id,
        'CONTRIBUTOR',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM (
        SELECT DISTINCT t.project_id, t.assignee_id AS user_id
        FROM task t
        JOIN project p ON p.id = t.project_id
        JOIN users u ON u.id_nik = t.assignee_id
        WHERE t.assignee_id IS NOT NULL
          AND u.deleted_at IS NULL
          AND u.is_active = true
          AND u.id_unit = p.unit_id

        UNION

        SELECT DISTINCT t.project_id, t.created_by AS user_id
        FROM task t
        JOIN project p ON p.id = t.project_id
        JOIN users u ON u.id_nik = t.created_by
        JOIN role r ON r.id_role = u.id_role
        WHERE t.created_by IS NOT NULL
          AND u.deleted_at IS NULL
          AND u.is_active = true
          AND u.id_unit = p.unit_id
          AND r.nama_role = 'STAFF'

        UNION

        SELECT DISTINCT p.id AS project_id, p.created_by AS user_id
        FROM project p
        JOIN users u ON u.id_nik = p.created_by
        JOIN role r ON r.id_role = u.id_role
        WHERE p.created_by IS NOT NULL
          AND u.deleted_at IS NULL
          AND u.is_active = true
          AND u.id_unit = p.unit_id
          AND r.nama_role = 'STAFF'
      ) src
      ON CONFLICT (project_id, user_id) DO NOTHING;
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('project_members');
  },
};
