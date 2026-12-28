'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('daily_subtask_check', {
      id: {
        type: Sequelize.STRING(32),
        defaultValue: Sequelize.literal("generate_dated_id('DSC', 'daily_subtask_check', 'id')"),
        primaryKey: true,
        allowNull: false,
      },
      task_id: {
        type: Sequelize.STRING(32),
        allowNull: false,
        references: { model: 'task', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      worklog_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: { model: 'worklog', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      user_id: {
        type: Sequelize.STRING(50),
        allowNull: false,
        references: { model: 'users', key: 'id_nik' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      work_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      template_subtask_id: {
        type: Sequelize.STRING(32),
        allowNull: true,
        references: { model: 'subtask', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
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
      is_carry_over: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      carry_from_date: {
        type: Sequelize.DATEONLY,
        allowNull: true,
      },
      sort_order: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      completed_by: {
        type: Sequelize.STRING(50),
        allowNull: true,
        references: { model: 'users', key: 'id_nik' },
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

    await queryInterface.addIndex('daily_subtask_check', ['task_id', 'work_date'], {
      name: 'idx_daily_subtask_check_task_date',
    });
    await queryInterface.addIndex('daily_subtask_check', ['worklog_id'], {
      name: 'idx_daily_subtask_check_worklog_id',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('daily_subtask_check');
  },
};
