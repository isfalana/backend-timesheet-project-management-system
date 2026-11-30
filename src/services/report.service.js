const { Op } = require('sequelize');
const { Task, Worklog, Project, Unit, User, Role } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS } = require('../constants/statuses');
const { resolveUnitScope } = require('../middleware/authorize');
const {
  getTodayJakarta,
  getWeekRangeJakarta,
  getMonthRangeJakarta,
  listDatesBetween,
} = require('../utils/date');
const { toCsv } = require('../utils/csv');

const resolveDateWindow = (query) => {
  const today = getTodayJakarta();
  if (query.period === 'daily') {
    const day = query.start_date || today;
    return { start_date: day, end_date: day };
  }
  if (query.period === 'weekly') {
    const range = getWeekRangeJakarta(query.start_date || today);
    return { start_date: range.start, end_date: range.end };
  }
  if (query.period === 'monthly') {
    const range = getMonthRangeJakarta(query.start_date || today);
    return { start_date: range.start, end_date: range.end };
  }
  const monthDefault = getMonthRangeJakarta(today);
  return {
    start_date: query.start_date || monthDefault.start,
    end_date: query.end_date || today,
  };
};

const getTasksReport = async (query, actor) => {
  const actorRole = getRoleName(actor);
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.project_id) where.project_id = query.project_id;
  if (query.status) where.status = query.status;
  if (query.work_mode) where.work_mode = query.work_mode;

  if (actorRole === ROLES.STAFF) {
    where[Op.or] = [{ assignee_id: actor.id_nik }, { created_by: actor.id_nik }];
  } else if (query.user_id) {
    where.assignee_id = query.user_id;
  }

  const today = getTodayJakarta();
  if (query.overdue === true) {
    where.deadline = { [Op.lt]: today };
    where.status = query.status || { [Op.ne]: TASK_STATUS.APPROVED };
  }

  if (query.start_date || query.end_date) {
    where.created_at = {};
    if (query.start_date) where.created_at[Op.gte] = new Date(`${query.start_date}T00:00:00+07:00`);
    if (query.end_date) where.created_at[Op.lte] = new Date(`${query.end_date}T23:59:59+07:00`);
  }

  const tasks = await Task.findAll({
    where,
    include: [
      { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
      { model: Project, as: 'project', attributes: ['id', 'name', 'code', 'project_type'] },
      { model: User, as: 'assignee', attributes: ['id_nik', 'nama_karyawan'] },
    ],
    order: [['created_at', 'DESC']],
  });

  const summary = {
    total_tasks: tasks.length,
    total_estimated_minutes: 0,
    total_actual_minutes: 0,
    overdue_count: 0,
    by_status: { DRAFT: 0, IN_PROGRESS: 0, SUBMITTED: 0, APPROVED: 0, REVISION: 0 },
  };

  const rows = tasks.map((t) => {
    const plain = t.get({ plain: true });
    const isOverdue = Boolean(plain.deadline && plain.deadline < today && plain.status !== TASK_STATUS.APPROVED);
    summary.total_estimated_minutes += plain.estimated_minutes || 0;
    summary.total_actual_minutes += plain.actual_minutes || 0;
    if (isOverdue) summary.overdue_count += 1;
    summary.by_status[plain.status] = (summary.by_status[plain.status] || 0) + 1;
    return { ...plain, is_overdue: isOverdue };
  });

  return { summary, items: rows };
};

const getWorklogsReport = async (query, actor) => {
  const actorRole = getRoleName(actor);
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const { start_date, end_date } = resolveDateWindow(query);

  const where = {
    work_date: { [Op.gte]: start_date, [Op.lte]: end_date },
  };
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (actorRole === ROLES.STAFF) {
    where.user_id = actor.id_nik;
  } else if (query.user_id) {
    where.user_id = query.user_id;
  }

  const taskInclude = {
    model: Task,
    as: 'task',
    attributes: ['id', 'title', 'status', 'work_mode', 'project_id'],
    include: [{ model: Project, as: 'project', attributes: ['id', 'name', 'code'] }],
    ...(query.project_id ? { where: { project_id: query.project_id }, required: true } : {}),
  };

  const worklogs = await Worklog.findAll({
    where,
    include: [
      taskInclude,
      {
        model: User,
        as: 'user',
        attributes: ['id_nik', 'nama_karyawan', 'id_role'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
      { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
    ],
    order: [['work_date', 'DESC'], ['created_at', 'DESC']],
  });

  const userSummaryMap = {};
  let totalMinutes = 0;

  for (const w of worklogs) {
    totalMinutes += w.duration_minutes;
    if (!userSummaryMap[w.user_id]) {
      userSummaryMap[w.user_id] = {
        id_nik: w.user_id,
        nama_karyawan: w.user?.nama_karyawan || '',
        nama_unit: w.unit?.nama_unit || '',
        worklog_count: 0,
        total_minutes: 0,
        active_dates: new Set(),
      };
    }
    userSummaryMap[w.user_id].worklog_count += 1;
    userSummaryMap[w.user_id].total_minutes += w.duration_minutes;
    userSummaryMap[w.user_id].active_dates.add(w.work_date);
  }

  const byUser = Object.values(userSummaryMap).map((entry) => ({
    id_nik: entry.id_nik,
    nama_karyawan: entry.nama_karyawan,
    nama_unit: entry.nama_unit,
    worklog_count: entry.worklog_count,
    total_minutes: entry.total_minutes,
    logged_days: entry.active_dates.size,
  }));

  return {
    period: { start_date, end_date },
    summary: {
      total_worklogs: worklogs.length,
      total_minutes: totalMinutes,
      unique_users: byUser.length,
    },
    by_user: byUser,
    items: worklogs,
  };
};

const getWorklogCompletenessReport = async (query, actor) => {
  const actorRole = getRoleName(actor);
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const { start_date, end_date } = resolveDateWindow(query);

  const expectedDates = listDatesBetween(start_date, end_date);
  const memberWhere = {};
  if (scopedUnitId) memberWhere.id_unit = scopedUnitId;
  if (actorRole === ROLES.STAFF) {
    memberWhere.id_nik = actor.id_nik;
  } else if (query.user_id) {
    memberWhere.id_nik = query.user_id;
  }

  const members = await User.findAll({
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
  });

  const memberIds = members.map((m) => m.id_nik);
  const worklogs = memberIds.length
    ? await Worklog.findAll({
        where: {
          user_id: memberIds,
          work_date: { [Op.gte]: start_date, [Op.lte]: end_date },
        },
        attributes: ['user_id', 'work_date', 'duration_minutes'],
        raw: true,
      })
    : [];

  const logsByUser = {};
  for (const w of worklogs) {
    if (!logsByUser[w.user_id]) {
      logsByUser[w.user_id] = { dates: new Set(), totalMinutes: 0, entryCount: 0 };
    }
    logsByUser[w.user_id].dates.add(w.work_date);
    logsByUser[w.user_id].totalMinutes += Number(w.duration_minutes);
    logsByUser[w.user_id].entryCount += 1;
  }

  const items = members.map((m) => {
    const info = logsByUser[m.id_nik] || { dates: new Set(), totalMinutes: 0, entryCount: 0 };
    const missingDates = expectedDates.filter((d) => !info.dates.has(d));
    const loggedDays = info.dates.size;
    const completenessPercent = expectedDates.length
      ? Math.round((loggedDays / expectedDates.length) * 100)
      : 0;

    return {
      id_nik: m.id_nik,
      nama_karyawan: m.nama_karyawan,
      role: m.role,
      unit: m.unit,
      total_days_in_range: expectedDates.length,
      logged_days: loggedDays,
      missing_days_count: missingDates.length,
      missing_dates: missingDates,
      worklog_entries: info.entryCount,
      total_minutes: info.totalMinutes,
      completeness_percent: completenessPercent,
    };
  });

  return {
    period: { start_date, end_date, total_days: expectedDates.length },
    items,
  };
};

const exportReportCsv = async (query, actor) => {
  const reportType = query.type || 'tasks';
  const today = getTodayJakarta();

  if (reportType === 'worklogs') {
    const report = await getWorklogsReport(query, actor);
    const csvContent = toCsv(
      [
        { label: 'Tanggal', key: 'work_date' },
        { label: 'Unit', accessor: (r) => r.unit?.nama_unit || '' },
        { label: 'Project', accessor: (r) => r.task?.project?.name || '' },
        { label: 'Task', accessor: (r) => r.task?.title || '' },
        { label: 'NIK', accessor: (r) => r.user?.id_nik || '' },
        { label: 'Pegawai', accessor: (r) => r.user?.nama_karyawan || '' },
        { label: 'Durasi (Menit)', key: 'duration_minutes' },
        { label: 'Progres (%)', key: 'progress_percent' },
        { label: 'Deskripsi Pekerjaan', key: 'description' },
        { label: 'Kendala', key: 'obstacles' },
        { label: 'Pengingat Berikutnya', key: 'next_reminder' },
        { label: 'Status Review', key: 'approval_status' },
      ],
      report.items
    );
    return {
      filename: `laporan-worklog-${today}.csv`,
      csvContent,
    };
  }

  if (reportType === 'completeness') {
    const report = await getWorklogCompletenessReport(query, actor);
    const csvContent = toCsv(
      [
        { label: 'NIK', key: 'id_nik' },
        { label: 'Pegawai', key: 'nama_karyawan' },
        { label: 'Role', accessor: (r) => r.role?.nama_role || '' },
        { label: 'Unit', accessor: (r) => r.unit?.nama_unit || '' },
        { label: 'Total Hari Rentang', key: 'total_days_in_range' },
        { label: 'Hari Terisi', key: 'logged_days' },
        { label: 'Hari Kosong', key: 'missing_days_count' },
        { label: 'Kelengkapan (%)', key: 'completeness_percent' },
        { label: 'Total Durasi (Menit)', key: 'total_minutes' },
      ],
      report.items
    );
    return {
      filename: `laporan-kelengkapan-worklog-${today}.csv`,
      csvContent,
    };
  }

  const report = await getTasksReport(query, actor);
  const csvContent = toCsv(
    [
      { label: 'Unit', accessor: (r) => r.unit?.nama_unit || '' },
      { label: 'Project', accessor: (r) => r.project?.name || '' },
      { label: 'Judul Task', key: 'title' },
      { label: 'Mode Kerja', key: 'work_mode' },
      { label: 'Prioritas', key: 'priority' },
      { label: 'Status', key: 'status' },
      { label: 'Progres (%)', key: 'progress_percent' },
      { label: 'Penanggung Jawab', accessor: (r) => r.assignee?.nama_karyawan || '' },
      { label: 'Estimasi (Menit)', key: 'estimated_minutes' },
      { label: 'Realisasi (Menit)', key: 'actual_minutes' },
      { label: 'Deadline', key: 'deadline' },
      { label: 'Terlambat', accessor: (r) => (r.is_overdue ? 'Ya' : 'Tidak') },
    ],
    report.items
  );
  return {
    filename: `laporan-task-${today}.csv`,
    csvContent,
  };
};

module.exports = {
  getTasksReport,
  getWorklogsReport,
  getWorklogCompletenessReport,
  exportReportCsv,
};
