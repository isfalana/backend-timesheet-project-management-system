'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Worklog (Singular)
    await queryInterface.createTable('worklog', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('WL', 'worklog', 'id')"),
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
      user_id: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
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
      work_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      duration_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      progress_percent: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      obstacles: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      next_reminder: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      approval_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'RECORDED',
      },
      review_note: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      reviewed_by: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      reviewed_at: {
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
    });

    await queryInterface.addIndex('worklog', ['task_id'], { name: 'idx_worklog_task_id' });
    await queryInterface.addIndex('worklog', ['user_id', 'work_date'], {
      name: 'idx_worklog_user_work_date',
    });
    await queryInterface.addIndex('worklog', ['unit_id'], { name: 'idx_worklog_unit_id' });
    await queryInterface.addIndex('worklog', ['deleted_at'], { name: 'idx_worklog_deleted_at' });

    // 2. Task History / Progress History (Mirip laporan_history)
    await queryInterface.createTable('task_history', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('HIST', 'task_history', 'id')"),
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
      worklog_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: {
          model: 'worklog',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      actor_id: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      activity_type: {
        type: Sequelize.STRING(60),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      previous_status: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      new_status: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      previous_progress: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      new_progress: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      old_value: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      new_value: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      metadata: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('task_history', ['task_id'], { name: 'idx_task_history_task_id' });
    await queryInterface.addIndex('task_history', ['actor_id'], { name: 'idx_task_history_actor_id' });
    await queryInterface.addIndex('task_history', ['created_at'], { name: 'idx_task_history_created_at' });

    // 3. Task Comment (Catatan / Kendala / Catatan Revisi)
    await queryInterface.createTable('task_comment', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('CMT', 'task_comment', 'id')"),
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
      user_id: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      comment: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      is_revision_note: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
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

    await queryInterface.addIndex('task_comment', ['task_id'], { name: 'idx_task_comment_task_id' });

    // 4. Task Attachment (Evidence / Lampiran Bukti)
    await queryInterface.createTable('task_attachment', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('ATT', 'task_attachment', 'id')"),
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
      worklog_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: {
          model: 'worklog',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      file_path: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      file_size: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      mime_type: {
        type: Sequelize.STRING(120),
        allowNull: false,
      },
      uploaded_by: {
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
    });

    await queryInterface.addIndex('task_attachment', ['task_id'], { name: 'idx_task_attachment_task_id' });

    // 5. Notifications (Aligned with Aplikasi Laporan)
    await queryInterface.createTable('notifications', {
      id_notification: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('NTF', 'notifications', 'id_notification')"),
        primaryKey: true,
        allowNull: false,
      },
      id_nik: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: {
          model: 'users',
          key: 'id_nik',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      id_task: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: {
          model: 'task',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      title: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      body: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      type: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      is_read: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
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

    await queryInterface.addIndex('notifications', ['id_nik'], { name: 'idx_notifications_id_nik' });
    await queryInterface.addIndex('notifications', ['is_read'], { name: 'idx_notifications_is_read' });
    await queryInterface.addIndex('notifications', ['created_at'], { name: 'idx_notifications_created_at' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('notifications');
    await queryInterface.dropTable('task_attachment');
    await queryInterface.dropTable('task_comment');
    await queryInterface.dropTable('task_history');
    await queryInterface.dropTable('worklog');
  },
};
