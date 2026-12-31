'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Prioritas (Aligned with Aplikasi Laporan)
    await queryInterface.createTable('prioritas', {
      id_prioritas: {
        type: Sequelize.STRING(20),
        primaryKey: true,
        allowNull: false,
      },
      nama_prioritas: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },
      urutan: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
      },
      batas_sisa_hari: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('prioritas', ['is_active', 'urutan'], {
      name: 'idx_prioritas_active_urutan',
    });

    // Seed initial default priorities
    await queryInterface.bulkInsert('prioritas', [
      {
        id_prioritas: 'P-01',
        nama_prioritas: 'Kritis',
        urutan: 1,
        batas_sisa_hari: 0,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id_prioritas: 'P-02',
        nama_prioritas: 'Tinggi',
        urutan: 2,
        batas_sisa_hari: 1,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id_prioritas: 'P-03',
        nama_prioritas: 'Sedang',
        urutan: 3,
        batas_sisa_hari: 3,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id_prioritas: 'P-04',
        nama_prioritas: 'Rendah',
        urutan: 4,
        batas_sisa_hari: 7,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ], { ignoreDuplicates: true });

    // 2. Template Kegiatan (Mirip template_tindakan)
    await queryInterface.createTable('template_kegiatan', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('TPL', 'template_kegiatan', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      unit_id: {
        type: Sequelize.STRING(20),
        allowNull: true,
        references: {
          model: 'unit',
          key: 'id_unit',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      default_target: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      default_duration_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 60,
      },
      frequency: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'DAILY',
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_by: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('template_kegiatan', ['unit_id'], {
      name: 'idx_template_kegiatan_unit_id',
    });

    // 3. Project (Singular)
    await queryInterface.createTable('project', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('PRJ', 'project', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      unit_id: {
        type: Sequelize.STRING(20),
        allowNull: false,
        references: {
          model: 'unit',
          key: 'id_unit',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      name: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      code: {
        type: Sequelize.STRING(60),
        allowNull: true,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      project_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'PROJECT',
      },
      status: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'PLANNING',
      },
      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },
      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },
      target_completion_percent: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 100,
      },
      current_progress_percent: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      created_by: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('project', ['unit_id'], {
      name: 'idx_project_unit_id',
    });
    await queryInterface.addIndex('project', ['status'], {
      name: 'idx_project_status',
    });
    await queryInterface.addIndex('project', ['deleted_at'], {
      name: 'idx_project_deleted_at',
    });

    // 4. Task (Singular)
    await queryInterface.createTable('task', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('TSK', 'task', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      project_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: {
          model: 'project',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      unit_id: {
        type: Sequelize.STRING(20),
        allowNull: false,
        references: {
          model: 'unit',
          key: 'id_unit',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      id_prioritas: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'P-03',
        references: {
          model: 'prioritas',
          key: 'id_prioritas',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      template_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: {
          model: 'template_kegiatan',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      assignee_id: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_by: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      title: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      target: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      result_summary: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      work_mode: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PROJECT',
      },
      priority: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'MEDIUM',
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      progress_percent: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      estimated_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      actual_duration_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      actual_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      deadline: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      approved_by: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      approved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      approval_notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      revision_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      last_revision_note: {
        type: Sequelize.TEXT,
        allowNull: true,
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('task', ['project_id'], { name: 'idx_task_project_id' });
    await queryInterface.addIndex('task', ['unit_id'], { name: 'idx_task_unit_id' });
    await queryInterface.addIndex('task', ['id_prioritas'], { name: 'idx_task_id_prioritas' });
    await queryInterface.addIndex('task', ['assignee_id'], { name: 'idx_task_assignee_id' });
    await queryInterface.addIndex('task', ['status'], { name: 'idx_task_status' });
    await queryInterface.addIndex('task', ['deadline'], { name: 'idx_task_deadline' });
    await queryInterface.addIndex('task', ['deleted_at'], { name: 'idx_task_deleted_at' });

    // 5. Subtask (Singular)
    await queryInterface.createTable('subtask', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('SUB', 'subtask', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      task_id: {
        type: Sequelize.STRING(32),
        allowNull: false,
        references: {
          model: 'task',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      title: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },
      is_completed: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      sort_order: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      created_by: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      completed_by: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      completed_at: {
        type: Sequelize.DATE,
        allowNull: true,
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

    await queryInterface.addIndex('subtask', ['task_id'], { name: 'idx_subtask_task_id' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('subtask');
    await queryInterface.dropTable('task');
    await queryInterface.dropTable('project');
    await queryInterface.dropTable('template_kegiatan');
    await queryInterface.dropTable('prioritas');
  },
};
