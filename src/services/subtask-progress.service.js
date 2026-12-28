const { Task, Subtask } = require('../models');
const { isRoutineTask, getDailyChecklistProgress } = require('./daily-checklist.service');

const getSubtaskProgress = async (taskId, transaction, { workDate = null, routine = null } = {}) => {
  const task = await Task.findByPk(taskId, {
    attributes: ['id', 'work_mode', 'project_id'],
    transaction,
  });
  const isRoutine = routine === null ? await isRoutineTask(task, transaction) : routine;
  if (isRoutine) {
    const summary = await getDailyChecklistProgress(taskId, { workDate, transaction });
    return summary ? summary.progress_percent : null;
  }

  const total = await Subtask.count({ where: { task_id: taskId }, transaction });
  if (total === 0) return null;

  const completed = await Subtask.count({
    where: { task_id: taskId, is_completed: true },
    transaction,
  });
  return Math.round((completed / total) * 100);
};

module.exports = { getSubtaskProgress };
