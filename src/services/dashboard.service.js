const { Op } = require('sequelize');
const { sequelize, Unit, User, Project, Task, Worklog } = require('../models');
const { ROLES } = require('../constants/roles');
const { TASK_STATUS, PROJECT_STATUS } = require('../constants/statuses');
const { resolveUnitScope } = require('../middleware/authorize');
const {
  getTodayJakarta,
  addDaysToDateString,
  getWeekRangeJakarta,
  getMonthRangeJakarta,
} = require('../utils/date');

const getSummary = async (query, actor) => {
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const targetDate = query.date || getTodayJakarta();
  const weekRange = getWeekRangeJakarta(targetDate);
  const monthRange = getMonthRangeJakarta(targetDate);
  const dueSoonLimit = addDaysToDateString(targetDate, 3);

  const taskWhere = {};
  const projectWhere = {};
  const worklogWhere = {};

  if (scopedUnitId) {
    taskWhere.unit_id = scopedUnitId;
    projectWhere.unit_id = scopedUnitId;
    worklogWhere.unit_id = scopedUnitId;
  }

  if (query.project_id) {
    taskWhere.project_id = query.project_id;
  }

  if (actor.role === ROLES.STAFF) {
    taskWhere[Op.or] = [{ assignee_id: actor.id }, { created_by: actor.id }];
    worklogWhere.user_id = actor.id;
  } else if (query.user_id) {
    taskWhere.assignee_id = query.user_id;
    worklogWhere.user_id = query.user_id;
  }

  const [
    activeUnitsCount,
    activeUsersCount,
    activeProjectsCount,
    statusRows,
    overdueTasks,
    dueSoonTasks,
    revisionTasks,
    todayMinutesRow,
    weekMinutesRow,
    monthMinutesRow,
  ] = await Promise.all([
    actor.role === ROLES.ADMIN
      ? Unit.count({ where: { is_active: true, ...(scopedUnitId ? { id: scopedUnitId } : {}) } })
      : Promise.resolve(1),
    actor.role === ROLES.STAFF
      ? Promise.resolve(1)
      : User.count({ where: { is_active: true, ...(scopedUnitId ? { unit_id: scopedUnitId } : {}) } }),
    Project.count({
      where: {
        ...projectWhere,
        status: { [Op.in]: [PROJECT_STATUS.PLANNING, PROJECT_STATUS.ACTIVE] },
      },
    }),
    Task.findAll({
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      where: taskWhere,
      group: ['status'],
      raw: true,
    }),
    Task.findAll({
      where: {
        ...taskWhere,
        deadline: { [Op.lt]: targetDate },
        status: { [Op.ne]: TASK_STATUS.APPROVED },
      },
      include: [
        { model: Project, as: 'project', attributes: ['id', 'name'] },
        { model: Unit, as: 'unit', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'assignee', attributes: ['id', 'username', 'full_name'] },
      ],
      order: [['deadline', 'ASC']],
      limit: 10,
    }),
    Task.findAll({
      where: {
        ...taskWhere,
        deadline: { [Op.gte]: targetDate, [Op.lte]: dueSoonLimit },
        status: { [Op.ne]: TASK_STATUS.APPROVED },
      },
      include: [
        { model: Project, as: 'project', attributes: ['id', 'name'] },
        { model: Unit, as: 'unit', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'assignee', attributes: ['id', 'username', 'full_name'] },
      ],
      order: [['deadline', 'ASC']],
      limit: 10,
    }),
    Task.findAll({
      where: {
        ...taskWhere,
        status: TASK_STATUS.REVISION,
      },
      include: [
        { model: Project, as: 'project', attributes: ['id', 'name'] },
        { model: Unit, as: 'unit', attributes: ['id', 'name', 'code'] },
        { model: User, as: 'assignee', attributes: ['id', 'username', 'full_name'] },
      ],
      order: [['updated_at', 'DESC']],
      limit: 10,
    }),
    Worklog.findOne({
      attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('duration_minutes')), 0), 'total']],
      where: { ...worklogWhere, work_date: targetDate },
      raw: true,
    }),
    Worklog.findOne({
      attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('duration_minutes')), 0), 'total']],
      where: { ...worklogWhere, work_date: { [Op.gte]: weekRange.start, [Op.lte]: weekRange.end } },
      raw: true,
    }),
    Worklog.findOne({
      attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('duration_minutes')), 0), 'total']],
      where: { ...worklogWhere, work_date: { [Op.gte]: monthRange.start, [Op.lte]: monthRange.end } },
      raw: true,
    }),
  ]);

  const tasksByStatus = {
    DRAFT: 0,
    IN_PROGRESS: 0,
    SUBMITTED: 0,
    APPROVED: 0,
    REVISION: 0,
  };
  let totalTasks = 0;
  for (const r of statusRows) {
    const c = Number(r.count);
    tasksByStatus[r.status] = c;
    totalTasks += c;
  }

  let missingWorklogUsers = [];
  if (actor.role !== ROLES.STAFF) {
    const memberWhere = {
      is_active: true,
      role: { [Op.in]: [ROLES.STAFF, ROLES.KEPALA_UNIT] },
    };
    if (scopedUnitId) memberWhere.unit_id = scopedUnitId;

    const [members, loggedUsers] = await Promise.all([
      User.findAll({
        where: memberWhere,
        attributes: ['id', 'username', 'full_name', 'role', 'unit_id'],
        include: [{ model: Unit, as: 'unit', attributes: ['id', 'name', 'code'] }],
        order: [['full_name', 'ASC']],
      }),
      Worklog.findAll({
        attributes: [[sequelize.fn('DISTINCT', sequelize.col('user_id')), 'user_id']],
        where: {
          work_date: targetDate,
          ...(scopedUnitId ? { unit_id: scopedUnitId } : {}),
        },
        raw: true,
      }),
    ]);

    const loggedSet = new Set(loggedUsers.map((u) => u.user_id));
    missingWorklogUsers = members.filter((m) => !loggedSet.has(m.id));
  }

  return {
    reference_date: targetDate,
    scope: {
      role: actor.role,
      unit_id: scopedUnitId,
      user_id: actor.role === ROLES.STAFF ? actor.id : query.user_id || null,
    },
    totals: {
      active_units: activeUnitsCount,
      active_users: activeUsersCount,
      active_projects: activeProjectsCount,
      total_tasks: totalTasks,
      overdue_tasks: overdueTasks.length,
      due_soon_tasks: dueSoonTasks.length,
      revision_tasks: tasksByStatus.REVISION,
      pending_approval_tasks: tasksByStatus.SUBMITTED,
    },
    tasks_by_status: tasksByStatus,
    worklog_minutes: {
      today: Number(todayMinutesRow?.total || 0),
      this_week: Number(weekMinutesRow?.total || 0),
      this_month: Number(monthMinutesRow?.total || 0),
    },
    missing_worklog_users: missingWorklogUsers,
    overdue_task_list: overdueTasks,
    due_soon_task_list: dueSoonTasks,
    revision_task_list: revisionTasks,
  };
};

module.exports = {
  getSummary,
};
