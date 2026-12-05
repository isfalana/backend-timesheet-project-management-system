const { Op } = require('sequelize');
const { sequelize, Worklog, Task, Project, Unit, User, ProgressHistory } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS, WORKLOG_APPROVAL_STATUS } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { getTodayJakarta, addDaysToDateString } = require('../utils/date');
const settingService = require('./setting.service');
const { recordActivity } = require('./audit.service');
const { getSubtaskProgress } = require('./subtask-progress.service');

const WORKLOG_INCLUDE = [
  {
    model: Task,
    as: 'task',
    attributes: ['id', 'title', 'status', 'work_mode', 'progress_percent', 'estimated_minutes', 'actual_minutes', 'deadline'],
    include: [{ model: Project, as: 'project', attributes: ['id', 'name', 'code'] }],
  },
  { model: User, as: 'user', attributes: ['id_nik', 'nama_karyawan', 'id_role'] },
  { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
  { model: User, as: 'reviewer', attributes: ['id_nik', 'nama_karyawan'] },
];

const recalculateTaskActualMinutes = async (taskId, transaction) => {
  const result = await Worklog.findOne({
    attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('duration_minutes')), 0), 'total']],
    where: { task_id: taskId },
    raw: true,
    transaction,
  });
  const totalMinutes = Number(result?.total || 0);
  await Task.update(
    { actual_minutes: totalMinutes, actual_duration_minutes: totalMinutes },
    { where: { id: taskId }, transaction }
  );
  return totalMinutes;
};

const validateDailyWorkHours = async ({ userId, workDate, durationMinutes, excludeWorklogId = null, transaction }) => {
  const policy = await settingService.getWorkHoursPolicy();
  const today = getTodayJakarta();
  const maxAllowedDate = addDaysToDateString(today, policy.allow_future_worklog_days || 0);

  if (workDate > maxAllowedDate) {
    throw ApiError.unprocessable(
      `Tanggal worklog (${workDate}) melebihi batas tanggal yang diizinkan (${maxAllowedDate})`,
      { work_date: workDate, max_allowed_date: maxAllowedDate },
      'FUTURE_WORKLOG_NOT_ALLOWED'
    );
  }

  const where = { user_id: userId, work_date: workDate };
  if (excludeWorklogId) {
    where.id = { [Op.ne]: excludeWorklogId };
  }

  const existingSumRow = await Worklog.findOne({
    attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('duration_minutes')), 0), 'total']],
    where,
    raw: true,
    transaction,
  });

  const existingMinutes = Number(existingSumRow?.total || 0);
  const newDailyTotal = existingMinutes + durationMinutes;

  if (newDailyTotal > policy.max_daily_minutes) {
    throw ApiError.unprocessable(
      `Total durasi kerja harian pada ${workDate} (${newDailyTotal} menit) melebihi batas maksimal ${policy.max_daily_minutes} menit`,
      {
        work_date: workDate,
        existing_minutes: existingMinutes,
        requested_minutes: durationMinutes,
        max_daily_minutes: policy.max_daily_minutes,
      },
      'DAILY_HOURS_EXCEEDED'
    );
  }

  const warnings = [];
  if (newDailyTotal > policy.warn_over_minutes) {
    warnings.push(
      `Total durasi kerja harian pada ${workDate} mencapai ${newDailyTotal} menit (melebihi standar ${policy.warn_over_minutes} menit)`
    );
  }

  return { existingMinutes, newDailyTotal, warnings };
};

const listWorklogs = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['work_date', 'duration_minutes', 'progress_percent', 'created_at'],
    'work_date'
  );

  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.task_id) where.task_id = query.task_id;
  if (query.approval_status) where.approval_status = query.approval_status;

  if (getRoleName(actor) === ROLES.STAFF) {
    where.user_id = actor.id_nik;
  } else {
    if (query.user_id) where.user_id = query.user_id;
    if (query.only_mine) where.user_id = actor.id_nik;
  }

  if (query.start_date || query.end_date) {
    where.work_date = {};
    if (query.start_date) where.work_date[Op.gte] = query.start_date;
    if (query.end_date) where.work_date[Op.lte] = query.end_date;
  }

  if (query.search) {
    where[Op.or] = [
      { description: { [Op.iLike]: `%${query.search}%` } },
      { obstacles: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const include = [...WORKLOG_INCLUDE];
  if (query.project_id) {
    include[0] = {
      ...WORKLOG_INCLUDE[0],
      where: { project_id: query.project_id },
      required: true,
    };
  }

  const { count, rows } = await Worklog.findAndCountAll({
    where,
    include,
    limit,
    offset,
    order: [[sortBy, sortOrder], ['created_at', 'DESC']],
    distinct: true,
  });

  return {
    items: rows,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getWorklogById = async (id, actor) => {
  const worklog = await Worklog.findByPk(id, { include: WORKLOG_INCLUDE });
  if (!worklog) {
    throw ApiError.notFound('Worklog tidak ditemukan');
  }

  const actorRole = getRoleName(actor);
  if (actorRole === ROLES.KEPALA_UNIT && worklog.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda tidak dapat melihat worklog unit lain');
  }
  if (actorRole === ROLES.STAFF && worklog.user_id !== actor.id_nik) {
    throw ApiError.forbidden('Anda hanya dapat melihat worklog milik Anda sendiri');
  }

  return worklog;
};

const createWorklog = async (payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  return sequelize.transaction(async (t) => {
    const task = await Task.findByPk(payload.task_id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) {
      throw ApiError.notFound('Task tidak ditemukan');
    }

    if (actorRole !== ROLES.ADMIN && task.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak dapat mencatat worklog pada task unit lain');
    }

    if (actorRole === ROLES.STAFF && task.assignee_id !== actor.id_nik && task.created_by !== actor.id_nik) {
      throw ApiError.forbidden('Anda hanya dapat mencatat worklog pada task yang ditugaskan kepada Anda');
    }

    if (task.status === TASK_STATUS.APPROVED) {
      throw ApiError.badRequest('Task sudah berstatus APPROVED. Minta Kepala Unit membuka status ke REVISION terlebih dahulu sebelum menambah worklog.');
    }

    const progressPercent = payload.progress_percent;

    const dailyValidation = await validateDailyWorkHours({
      userId: actor.id_nik,
      workDate: payload.work_date,
      durationMinutes: payload.duration_minutes,
      transaction: t,
    });

    const worklog = await Worklog.create(
      {
        task_id: task.id,
        user_id: actor.id_nik,
        unit_id: task.unit_id,
        work_date: payload.work_date,
        duration_minutes: payload.duration_minutes,
        description: payload.description,
        progress_percent: progressPercent,
        obstacles: payload.obstacles || null,
        next_reminder: payload.next_reminder || null,
      },
      { transaction: t }
    );

    const prevStatus = task.status;
    const prevProgress = task.progress_percent;
    let nextStatus = task.status;

    if (payload.mark_submitted) {
      nextStatus = TASK_STATUS.SUBMITTED;
    } else if (task.status === TASK_STATUS.DRAFT || task.status === TASK_STATUS.REVISION) {
      nextStatus = TASK_STATUS.IN_PROGRESS;
    }

    const taskUpdates = {
      status: nextStatus,
      progress_percent: progressPercent,
    };
    if (nextStatus === TASK_STATUS.SUBMITTED) {
      taskUpdates.submitted_at = new Date();
    }
    if (payload.next_reminder !== undefined) {
      taskUpdates.reminder_note = payload.next_reminder;
    }

    await task.update(taskUpdates, { transaction: t });
    const actualMinutes = await recalculateTaskActualMinutes(task.id, t);

    await ProgressHistory.create(
      {
        task_id: task.id,
        worklog_id: worklog.id,
        actor_id: actor.id_nik,
        previous_status: prevStatus,
        new_status: nextStatus,
        previous_progress: prevProgress,
        new_progress: progressPercent,
        note: `Worklog harian (${payload.work_date}, ${payload.duration_minutes} menit): ${payload.description.slice(0, 120)}`,
      },
      { transaction: t }
    );

    await recordActivity({
      userId: actor.id_nik,
      action: 'WORKLOG_CREATED',
      entityType: 'worklog',
      entityId: worklog.id,
      metadata: {
        task_id: task.id,
        work_date: payload.work_date,
        duration_minutes: payload.duration_minutes,
        task_actual_minutes: actualMinutes,
      },
      ipAddress,
      transaction: t,
    });

    const created = await Worklog.findByPk(worklog.id, { include: WORKLOG_INCLUDE, transaction: t });
    return {
      worklog: created,
      meta: {
        daily_total_minutes: dailyValidation.newDailyTotal,
        warnings: dailyValidation.warnings,
      },
    };
  });
};

const updateWorklog = async (id, payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  return sequelize.transaction(async (t) => {
    const worklog = await Worklog.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!worklog) {
      throw ApiError.notFound('Worklog tidak ditemukan');
    }

    const task = await Task.findByPk(worklog.task_id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) {
      throw ApiError.notFound('Task terkait tidak ditemukan');
    }

    if (actorRole === ROLES.KEPALA_UNIT && worklog.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak dapat mengubah worklog unit lain');
    }
    if (actorRole === ROLES.STAFF && worklog.user_id !== actor.id_nik) {
      throw ApiError.forbidden('Anda hanya dapat mengubah worklog milik Anda sendiri');
    }
    if (task.status === TASK_STATUS.APPROVED || worklog.approval_status === WORKLOG_APPROVAL_STATUS.APPROVED) {
      throw ApiError.forbidden('Worklog atau task yang sudah disetujui tidak dapat diubah');
    }

    const nextDate = payload.work_date || worklog.work_date;
    const nextDuration = payload.duration_minutes ?? worklog.duration_minutes;
    const subtaskProgress = await getSubtaskProgress(task.id, t);
    const updates = {
      ...payload,
      progress_percent:
        payload.progress_percent ?? subtaskProgress ?? worklog.progress_percent,
    };

    const dailyValidation = await validateDailyWorkHours({
      userId: worklog.user_id,
      workDate: nextDate,
      durationMinutes: nextDuration,
      excludeWorklogId: worklog.id,
      transaction: t,
    });

    const prevProgress = task.progress_percent;
    await worklog.update(updates, { transaction: t });
    await recalculateTaskActualMinutes(task.id, t);

    if (updates.progress_percent !== undefined && updates.progress_percent !== prevProgress) {
      await task.update({ progress_percent: updates.progress_percent }, { transaction: t });
      await ProgressHistory.create(
        {
          task_id: task.id,
          worklog_id: worklog.id,
          actor_id: actor.id_nik,
          previous_status: task.status,
          new_status: task.status,
          previous_progress: prevProgress,
          new_progress: updates.progress_percent,
          note:
            subtaskProgress === null
              ? `Pembaruan worklog (${nextDate})`
              : `Progres diperbarui otomatis dari penyelesaian subtask (${nextDate})`,
        },
        { transaction: t }
      );
    }

    await recordActivity({
      userId: actor.id_nik,
      action: 'WORKLOG_UPDATED',
      entityType: 'worklog',
      entityId: worklog.id,
      metadata: payload,
      ipAddress,
      transaction: t,
    });

    const updated = await Worklog.findByPk(worklog.id, { include: WORKLOG_INCLUDE, transaction: t });
    return {
      worklog: updated,
      meta: {
        daily_total_minutes: dailyValidation.newDailyTotal,
        warnings: dailyValidation.warnings,
      },
    };
  });
};

const deleteWorklog = async (id, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  return sequelize.transaction(async (t) => {
    const worklog = await Worklog.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!worklog) {
      throw ApiError.notFound('Worklog tidak ditemukan');
    }
    const task = await Task.findByPk(worklog.task_id, { transaction: t, lock: t.LOCK.UPDATE });

    if (actorRole === ROLES.KEPALA_UNIT && worklog.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak dapat menghapus worklog unit lain');
    }
    if (actorRole === ROLES.STAFF && worklog.user_id !== actor.id_nik) {
      throw ApiError.forbidden('Anda hanya dapat menghapus worklog milik Anda sendiri');
    }
    if (
      worklog.approval_status === WORKLOG_APPROVAL_STATUS.APPROVED ||
      (task && task.status === TASK_STATUS.APPROVED)
    ) {
      throw ApiError.forbidden('Worklog atau task yang sudah disetujui tidak dapat dihapus');
    }

    const taskId = worklog.task_id;
    await worklog.destroy({ transaction: t });
    await recalculateTaskActualMinutes(taskId, t);

    await recordActivity({
      userId: actor.id_nik,
      action: 'WORKLOG_DELETED',
      entityType: 'worklog',
      entityId: id,
      metadata: { task_id: taskId },
      ipAddress,
      transaction: t,
    });
  });
};

const reviewWorklog = async (id, payload, actor, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const worklog = await Worklog.findByPk(id, { transaction: t });
    if (!worklog) {
      throw ApiError.notFound('Worklog tidak ditemukan');
    }

    if (getRoleName(actor) === ROLES.KEPALA_UNIT && worklog.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda hanya dapat mereview worklog di unit Anda');
    }

    if (payload.approval_status === WORKLOG_APPROVAL_STATUS.REVISION && (!payload.review_note || !payload.review_note.trim())) {
      throw ApiError.badRequest('Catatan review wajib diisi saat menandai worklog untuk revisi');
    }

    await worklog.update(
      {
        approval_status: payload.approval_status,
        review_note: payload.review_note || null,
        reviewed_by: actor.id_nik,
        reviewed_at: new Date(),
      },
      { transaction: t }
    );

    await recordActivity({
      userId: actor.id_nik,
      action: 'WORKLOG_REVIEWED',
      entityType: 'worklog',
      entityId: worklog.id,
      metadata: payload,
      ipAddress,
      transaction: t,
    });

    return Worklog.findByPk(worklog.id, { include: WORKLOG_INCLUDE, transaction: t });
  });
};

module.exports = {
  listWorklogs,
  getWorklogById,
  createWorklog,
  updateWorklog,
  deleteWorklog,
  reviewWorklog,
};
