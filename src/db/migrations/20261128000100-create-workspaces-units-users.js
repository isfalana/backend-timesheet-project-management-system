'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query('CREATE SEQUENCE IF NOT EXISTS seq_role_id START 1;');
    await queryInterface.sequelize.query('CREATE SEQUENCE IF NOT EXISTS seq_unit_id START 1;');
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE FUNCTION generate_prefixed_id(prefix text, seq_name text)
      RETURNS text AS $$
      DECLARE
        v bigint;
      BEGIN
        v := nextval(seq_name);
        IF v < 1000 THEN
          RETURN prefix || lpad(v::text, 3, '0');
        END IF;
        RETURN prefix || v::text;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE FUNCTION generate_dated_id(p_prefix text, p_table text, p_column text)
      RETURNS text AS $$
      DECLARE
        v_date text;
        v_prefix_date text;
        v_last_id text;
        v_next_seq int;
        v_sql text;
      BEGIN
        v_date := to_char(CURRENT_DATE, 'YYMMDD');
        v_prefix_date := p_prefix || v_date;
        v_sql := format('SELECT %I::text FROM %I WHERE %I::text LIKE %L ORDER BY %I DESC LIMIT 1',
                        p_column, p_table, p_column, v_prefix_date || '%', p_column);
        EXECUTE v_sql INTO v_last_id;
        IF v_last_id IS NULL THEN
          v_next_seq := 1;
        ELSE
          v_next_seq := substring(v_last_id from length(v_prefix_date) + 1)::int + 1;
        END IF;
        RETURN v_prefix_date || lpad(v_next_seq::text, 4, '0');
      END;
      $$ LANGUAGE plpgsql;
    `);

    // 1. Workspace
    await queryInterface.createTable('workspace', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('WS', 'workspace', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      description: {
        type: Sequelize.TEXT,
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
    });

    // 2. Role (Singular, aligned with Aplikasi Laporan)
    await queryInterface.createTable('role', {
      id_role: {
        type: Sequelize.STRING(20),
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.literal("generate_prefixed_id('ROLE-', 'seq_role_id')"),
      },
      nama_role: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      deskripsi: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      permissions: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: [],
      },
      izin_akses: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: [],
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

    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS uq_role_nama_role_active ON role (nama_role) WHERE deleted_at IS NULL;'
    );

    // 3. Unit (Singular, aligned with Aplikasi Laporan)
    await queryInterface.createTable('unit', {
      id_unit: {
        type: Sequelize.STRING(20),
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.literal("generate_prefixed_id('UNIT-', 'seq_unit_id')"),
      },
      workspace_id: {
        type: Sequelize.STRING(32),
        allowNull: false,
        references: {
          model: 'workspace',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      nik_karyawan: {
        type: Sequelize.STRING(50),
        allowNull: true,
      },
      nama_unit: {
        type: Sequelize.STRING(150),
        allowNull: false,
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

    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS uq_unit_nama_unit_active ON unit (nama_unit) WHERE deleted_at IS NULL;'
    );

    // 4. Users (Aligned with Aplikasi Laporan)
    await queryInterface.createTable('users', {
      id_nik: {
        type: Sequelize.STRING(50),
        primaryKey: true,
        allowNull: false,
      },
      id_unit: {
        type: Sequelize.STRING(20),
        allowNull: false,
        references: {
          model: 'unit',
          key: 'id_unit',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      id_role: {
        type: Sequelize.STRING(20),
        allowNull: false,
        references: {
          model: 'role',
          key: 'id_role',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      nama_karyawan: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      password: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      last_login: {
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

    // Foreign key from unit.nik_karyawan to users.id_nik (Kepala Unit)
    await queryInterface.addConstraint('unit', {
      fields: ['nik_karyawan'],
      type: 'foreign key',
      name: 'fk_unit_nik_karyawan',
      references: {
        table: 'users',
        field: 'id_nik',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    await queryInterface.addIndex('users', ['id_unit'], {
      name: 'idx_users_id_unit',
    });
    await queryInterface.addIndex('users', ['id_role'], {
      name: 'idx_users_id_role',
    });
    await queryInterface.addIndex('users', ['deleted_at'], {
      name: 'idx_users_deleted_at',
    });

    // 5. User Sessions (Refresh Tokens)
    await queryInterface.createTable('user_sessions', {
      id_session: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('SESS', 'user_sessions', 'id_session')"),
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
      token_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      device_id: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      user_agent: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      ip_address: {
        type: Sequelize.STRING(45),
        allowNull: true,
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      revoked_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      replaced_by_token_id: {
        type: Sequelize.STRING(32),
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

    await queryInterface.addIndex('user_sessions', ['id_nik'], {
      name: 'idx_user_sessions_id_nik',
    });
    await queryInterface.addIndex('user_sessions', ['expires_at'], {
      name: 'idx_user_sessions_expires_at',
    });

    // 6. User FCM Tokens
    await queryInterface.createTable('user_fcm_tokens', {
      id_fcm: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('FCM', 'user_fcm_tokens', 'id_fcm')"),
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
      fcm_token: {
        type: Sequelize.TEXT,
        allowNull: false,
        unique: true,
      },
      device_id: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      platform: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      last_used_at: {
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

    await queryInterface.addIndex('user_fcm_tokens', ['id_nik'], {
      name: 'idx_user_fcm_tokens_id_nik',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('user_fcm_tokens');
    await queryInterface.dropTable('user_sessions');
    await queryInterface.removeConstraint('unit', 'fk_unit_nik_karyawan').catch(() => {});
    await queryInterface.dropTable('users');
    await queryInterface.dropTable('unit');
    await queryInterface.dropTable('role');
    await queryInterface.dropTable('workspace');
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS generate_dated_id(text, text, text);');
    await queryInterface.sequelize.query('DROP FUNCTION IF EXISTS generate_prefixed_id(text, text);');
    await queryInterface.sequelize.query('DROP SEQUENCE IF EXISTS seq_unit_id;');
    await queryInterface.sequelize.query('DROP SEQUENCE IF EXISTS seq_role_id;');
  },
};
