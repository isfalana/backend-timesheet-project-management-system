const { Op } = require('sequelize');
const {
  sequelize,
  Project,
  Subtask,
  DailySubtaskCheck,
  ProgressHistory,
} = require('../models');
const { WORK_MODE } = require('../constants/statuses');

/**
 * Opsi B: task rutin memakai checklist harian (per tanggal), bukan flag is_completed global.
 * Item subtask pada task rutin berperan sebagai template/definisi pekerjaan harian.
 */
const isRoutineTask = async (task, transaction) => {
  if (!task) return false;
  if (task.work_mode === WORK_MODE.ROUTINE) return true;
  if (task.project?.project_type === WORK_MODE.ROUTINE) return true;
  if (task.project_id) {
    const project = await Project.findByPk(task.project_id, {
      attributes: ['project_type'],
      transaction,
    });
    return project?.project_type === WORK_MODE.ROUTINE;
  }
  return false;
};

const getDailyChecks = async (taskId, workDate, transaction) =>
  DailySubtaskCheck.findAll({
    where: { task_id: taskId, work_date: workDate },
    order: [
      ['sort_order', 'ASC'],
      ['created_at', 'ASC'],
    ],
    transaction,
  });

const getLatestDailyDate = async (taskId, transaction) => {
  const row = await DailySubtaskCheck.findOne({
    attributes: [[sequelize.fn('MAX', sequelize.col('work_date')), 'latest_date']],
    where: { task_id: taskId },
    raw: true,
    transaction,
  });
  return row?.latest_date || null;
};

/**
 * Pastikan checklist untuk (task, work_date) tersedia:
 * - Jika sudah ada: tambahkan item template baru yang belum ada (idempoten).
 * - Jika belum ada: bawa item tanggal sebelumnya yang belum selesai sebagai "tertunda",
 *   lalu tambahkan seluruh item template rutin sebagai item baru yang belum dicentang.
 */
const ensureDailyChecklist = async ({ task, userId, workDate, transaction }) => {
  const templateSubtasks = await Subtask.findAll({
    where: { task_id: task.id },
    order: [
      ['sort_order', 'ASC'],
      ['created_at', 'ASC'],
    ],
    transaction,
  });
  if (templateSubtasks.length === 0) return [];

  const rows = await getDailyChecks(task.id, workDate, transaction);
  if (rows.length > 0) {
    const existingTemplateIds = new Set(rows.map((r) => r.template_subtask_id).filter(Boolean));
    const missingTemplates = templateSubtasks.filter((st) => !existingTemplateIds.has(st.id));
    if (missingTemplates.length === 0) return rows;

    const created = await DailySubtaskCheck.bulkCreate(
      missingTemplates.map((st, idx) => ({
        task_id: task.id,
        user_id: userId,
        work_date: workDate,
        template_subtask_id: st.id,
        title: st.title,
        is_completed: false,
        is_carry_over: false,
        carry_from_date: null,
        sort_order: rows.length + idx,
      })),
      { transaction }
    );
    return [...rows, ...created];
  }

  const prevRow = await DailySubtaskCheck.findOne({
    attributes: [[sequelize.fn('MAX', sequelize.col('work_date')), 'previous_date']],
    where: { task_id: task.id, work_date: { [Op.lt]: workDate } },
    raw: true,
    transaction,
  });
  const previousDate = prevRow?.previous_date || null;
  const previousChecks = previousDate ? await getDailyChecks(task.id, previousDate, transaction) : [];

  const carryOverItems = previousChecks
    .filter((check) => !check.is_completed)
    .map((check, idx) => ({
      task_id: task.id,
      user_id: userId,
      work_date: workDate,
      worklog_id: null,
      template_subtask_id: check.template_subtask_id,
      title: check.title,
      is_completed: false,
      is_carry_over: true,
      carry_from_date: check.carry_from_date || previousDate,
      sort_order: idx,
    }));

  const freshItems = templateSubtasks.map((st, idx) => ({
    task_id: task.id,
    user_id: userId,
    work_date: workDate,
    worklog_id: null,
    template_subtask_id: st.id,
    title: st.title,
    is_completed: false,
    is_carry_over: false,
    carry_from_date: null,
    sort_order: carryOverItems.length + idx,
  }));

  return DailySubtaskCheck.bulkCreate([...carryOverItems, ...freshItems], { transaction });
};

const getDailyChecklistProgress = async (taskId, { workDate = null, transaction } = {}) => {
  const date = workDate || (await getLatestDailyDate(taskId, transaction));
  if (!date) return null;
  const rows = await getDailyChecks(taskId, date, transaction);
  if (rows.length === 0) return null;
  const completed = rows.filter((row) => row.is_completed).length;
  return {
    date,
    total: rows.length,
    completed,
    progress_percent: Math.round((completed / rows.length) * 100),
  };
};

const syncDailyChecklistProgress = async (task, actorId, transaction, note) => {
  const summary = await getDailyChecklistProgress(task.id, { transaction });
  if (!summary) return null;

  const previousProgress = Number(task.progress_percent || 0);
  if (summary.progress_percent !== previousProgress) {
    await task.update({ progress_percent: summary.progress_percent }, { transaction });
  }
  await ProgressHistory.create(
    {
      task_id: task.id,
      actor_id: actorId,
      activity_type: 'SUBTASK_PROGRESS',
      previous_status: task.status,
      new_status: task.status,
      previous_progress: previousProgress,
      new_progress: summary.progress_percent,
      note,
    },
    { transaction }
  );
  return summary.progress_percent;
};

module.exports = {
  isRoutineTask,
  getDailyChecks,
  getLatestDailyDate,
  ensureDailyChecklist,
  getDailyChecklistProgress,
  syncDailyChecklistProgress,
};
