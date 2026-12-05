const { Subtask } = require('../models');

const getSubtaskProgress = async (taskId, transaction) => {
  const total = await Subtask.count({ where: { task_id: taskId }, transaction });
  if (total === 0) return null;

  const completed = await Subtask.count({
    where: { task_id: taskId, is_completed: true },
    transaction,
  });
  return Math.round((completed / total) * 100);
};

module.exports = { getSubtaskProgress };
