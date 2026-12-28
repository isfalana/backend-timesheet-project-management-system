const { Op } = require('sequelize');
const { sequelize, Unit, User, Role, Project, Task, Worklog } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS, PROJECT_STATUS } = require('../constants/statuses');
const { resolveUnitScope } = require('../middleware/authorize');
const {
  getTodayJakarta,
  addDaysToDateString,
  getWeekRangeJakarta,
  getMonthRangeJakarta,
} = require('../utils/date');

const getSummary = async (query, actor) => {
  const actorRole = getRoleName(actor);
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const targetDate = query.date || getTodayJakarta();
  const endOfTargetDate = new Date(`${targetDate}T23:59:59.999+07:00`);
  const weekRange = getWeekRangeJakarta(targetDate);
  const monthRange = getMonthRangeJakarta(targetDate);
  const dueSoonLimit = addDaysToDateString(targetDate, 3);

  const taskWhere = {
    created_at: { [Op.lte]: endOfTargetDate },
  };
  const projectWhere = {
    created_at: { [Op.lte]: endOfTargetDate },
  };
  const worklogWhere = {};

  if (scopedUnitId) {
    taskWhere.unit_id = scopedUnitId;
    projectWhere.unit_id = scopedUnitId;
    worklogWhere.unit_id = scopedUnitId;
  }

  if (query.project_id) {
    taskWhere.project_id = query.project_id;
  }

  if (actorRole === ROLES.STAFF) {
    taskWhere[Op.or] = [{ assignee_id: actor.id_nik }, { created_by: actor.id_nik }];
    worklogWhere.user_id = actor.id_nik;
  } else if (query.user_id) {
    taskWhere.assignee_id = query.user_id;
    worklogWhere.user_id = query.user_id;
  }

  const taskDetailInclude = [
    { model: Project, as: 'project', attributes: ['id', 'name'] },
    { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
    { model: User, as: 'assignee', attributes: ['id_nik', 'nama_karyawan'] },
  ];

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
    pendingReviewWorklogsCount,
  ] = await Promise.all([
    actorRole === ROLES.ADMIN
      ? Unit.count({
          where: {
            created_at: { [Op.lte]: endOfTargetDate },
            ...(scopedUnitId ? { id_unit: scopedUnitId } : {}),
          },
        })
      : Promise.resolve(1),
    actorRole === ROLES.STAFF
      ? Promise.resolve(1)
      : User.count({
          where: {
            created_at: { [Op.lte]: endOfTargetDate },
            ...(scopedUnitId ? { id_unit: scopedUnitId } : {}),
          },
        }),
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
      include: taskDetailInclude,
      order: [['deadline', 'ASC']],
      limit: 10,
    }),
    Task.findAll({
      where: {
        ...taskWhere,
        deadline: { [Op.gte]: targetDate, [Op.lte]: dueSoonLimit },
        status: { [Op.ne]: TASK_STATUS.APPROVED },
      },
      include: taskDetailInclude,
      order: [['deadline', 'ASC']],
      limit: 10,
    }),
    Task.findAll({
      where: {
        ...taskWhere,
        status: TASK_STATUS.REVISION,
      },
      include: taskDetailInclude,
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
    Worklog.count({
      where: {
        ...worklogWhere,
        work_date: { [Op.lte]: targetDate },
        approval_status: 'RECORDED',
      },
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
  if (actorRole !== ROLES.STAFF) {
    const memberWhere = {
      created_at: { [Op.lte]: endOfTargetDate },
    };
    if (scopedUnitId) memberWhere.id_unit = scopedUnitId;

    const [members, loggedUsers] = await Promise.all([
      User.findAll({
        where: memberWhere,
        attributes: ['id_nik', 'nama_karyawan', 'id_role', 'id_unit'],
        include: [
          { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
          {
            model: Role,
            as: 'role',
            attributes: ['id_role', 'nama_role'],
            where: { nama_role: { [Op.in]: [ROLES.STAFF, ROLES.KEPALA_UNIT] } },
            required: true,
          },
        ],
        order: [['nama_karyawan', 'ASC']],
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
    missingWorklogUsers = members.filter((m) => !loggedSet.has(m.id_nik));
  }

  return {
    reference_date: targetDate,
    scope: {
      role: actorRole,
      unit_id: scopedUnitId,
      user_id: actorRole === ROLES.STAFF ? actor.id_nik : query.user_id || null,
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
      pending_review_worklogs: pendingReviewWorklogsCount,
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
