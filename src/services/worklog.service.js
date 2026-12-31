const { Op } = require('sequelize');
const {
  sequelize,
  Worklog,
  Task,
  Project,
  Unit,
  User,
  ProgressHistory,
  ProjectMember,
  Subtask,
  DailySubtaskCheck,
} = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS, WORKLOG_APPROVAL_STATUS, ALLOWED_TASK_TRANSITIONS } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { getTodayJakarta, addDaysToDateString } = require('../utils/date');
const settingService = require('./setting.service');
const { recordActivity } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { getSubtaskProgress } = require('./subtask-progress.service');
const {
  isRoutineTask,
  ensureDailyChecklist,
  getDailyChecklistProgress,
  getLatestDailyDate,
} = require('./daily-checklist.service');

const WORKLOG_INCLUDE = [
  {
    model: Task,
    as: 'task',
    attributes: [
      'id',
      'project_id',
      'title',
      'status',
      'work_mode',
      'progress_percent',
      'estimated_minutes',
      'actual_minutes',
      'deadline',
    ],
    include: [{ model: Project, as: 'project', attributes: ['id', 'name', 'code'] }],
  },
  { model: User, as: 'user', attributes: ['id_nik', 'nama_karyawan', 'id_role'] },
  { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
  { model: User, as: 'reviewer', attributes: ['id_nik', 'nama_karyawan'] },
  {
    model: DailySubtaskCheck,
    as: 'dailyChecks',
    separate: true,
    order: [['sort_order', 'ASC'], ['created_at', 'ASC']],
  },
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

    // Poin 6: Kepala Unit read-only pada worklog orang lain (hanya lihat/review).
    if (actorRole === ROLES.KEPALA_UNIT) {
      throw ApiError.forbidden('Kepala Unit hanya dapat melihat/mereview worklog, bukan membuat worklog');
    }

    if (actorRole === ROLES.STAFF) {
      const membership = await ProjectMember.findOne({
        where: { project_id: task.project_id, user_id: actor.id_nik },
        transaction: t,
      });
      if (!membership) {
        throw ApiError.forbidden('Anda bukan anggota project ini');
      }
      if (membership.membership_role !== 'CONTRIBUTOR') {
        throw ApiError.forbidden('Role anggota project Anda tidak memiliki izin membuat worklog');
      }
      if (task.assignee_id !== actor.id_nik && task.created_by !== actor.id_nik) {
        throw ApiError.forbidden('Anda hanya dapat mencatat worklog pada task yang ditugaskan kepada Anda');
      }
    } else if (actorRole !== ROLES.ADMIN) {
      throw ApiError.forbidden('Anda tidak memiliki akses untuk membuat worklog');
    }

    if (task.status === TASK_STATUS.APPROVED) {
      throw ApiError.badRequest('Task sudah berstatus APPROVED. Minta Kepala Unit membuka status ke REVISION terlebih dahulu sebelum menambah worklog.');
    }

    const isRoutine = await isRoutineTask(task, t);
    if (isRoutine) {
      await ensureDailyChecklist({
        task,
        userId: actor.id_nik,
        workDate: payload.work_date,
        transaction: t,
      });
    }
    const subtaskProgress = await getSubtaskProgress(task.id, t, {
      workDate: isRoutine ? payload.work_date : null,
      routine: isRoutine,
    });
    const hasSubtasks = subtaskProgress !== null;
    const prevProgress = Number(task.progress_percent || 0);
    const progressPercent = hasSubtasks ? subtaskProgress : payload.progress_percent;

    // A1: jika ada subtask, progress otomatis dari subtask (tidak manual).
    // Jika tidak ada subtask, user boleh set manual (divalidasi monotonik untuk create baru).
    if (!hasSubtasks) {
      if (prevProgress >= 100 && progressPercent < 100) {
        throw ApiError.badRequest('Progress tugas sudah 100% dan tidak dapat diturunkan');
      }
      if (prevProgress < 100 && progressPercent <= prevProgress) {
        throw ApiError.badRequest(
          `Progress terbaru harus lebih tinggi dari progress saat ini (${prevProgress}%), minimal ${Math.min(100, prevProgress + 1)}%`
        );
      }
    }

    // B1: validasi mark_submitted SEBELUM membuat worklog agar tidak ada side-effect saat ditolak.
    let nextStatus = task.status;
    if (payload.mark_submitted) {
      const allowedNext = ALLOWED_TASK_TRANSITIONS[task.status] || [];
      if (!allowedNext.includes(TASK_STATUS.SUBMITTED)) {
        throw ApiError.badRequest(
          `Tidak dapat mengirim task untuk review dari status ${task.status}`,
          { current_status: task.status, allowed_next: allowedNext },
          'INVALID_STATUS_TRANSITION'
        );
      }
      const checklistSummary = isRoutine
        ? await getDailyChecklistProgress(task.id, { workDate: payload.work_date, transaction: t })
        : null;
      const totalSubtasks = isRoutine
        ? (checklistSummary?.total || 0)
        : await Subtask.count({ where: { task_id: task.id }, transaction: t });
      if (totalSubtasks > 0) {
        const completedSubtasks = isRoutine
          ? (checklistSummary?.completed || 0)
          : await Subtask.count({ where: { task_id: task.id, is_completed: true }, transaction: t });
        if (completedSubtasks < totalSubtasks) {
          throw ApiError.badRequest(
            `Semua subtask harus selesai sebelum tugas dikirim untuk persetujuan (${completedSubtasks}/${totalSubtasks} selesai)`,
            { completed_subtasks: completedSubtasks, total_subtasks: totalSubtasks },
            'SUBTASKS_INCOMPLETE'
          );
        }
      }
      nextStatus = TASK_STATUS.SUBMITTED;
    } else if (task.status === TASK_STATUS.DRAFT || task.status === TASK_STATUS.REVISION) {
      nextStatus = TASK_STATUS.IN_PROGRESS;
    }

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

    if (isRoutine) {
      await DailySubtaskCheck.update(
        { worklog_id: worklog.id },
        {
          where: {
            task_id: task.id,
            work_date: payload.work_date,
            worklog_id: null,
          },
          transaction: t,
        }
      );
    }

    const prevStatus = task.status;
    const latestRoutineDate = isRoutine ? await getLatestDailyDate(task.id, t) : null;

    const taskUpdates = {
      status: nextStatus,
      ...(!isRoutine || !latestRoutineDate || payload.work_date >= latestRoutineDate
        ? { progress_percent: progressPercent }
        : {}),
    };
    if (nextStatus === TASK_STATUS.SUBMITTED) {
      taskUpdates.submitted_at = new Date();
    }
    if (payload.next_reminder !== undefined) {
      taskUpdates.reminder_note = payload.next_reminder;
    }

    await task.update(taskUpdates, { transaction: t });
    const actualMinutes = await recalculateTaskActualMinutes(task.id, t);

    // Poin 7: emit TASK_SUBMITTED saat worklog mark_submitted berhasil mengubah task ke SUBMITTED.
    // Policy sama dengan changeTaskStatus: kirim ke Kepala Unit (Unit.nik_karyawan), skip jika kosong/diri sendiri.
    if (nextStatus === TASK_STATUS.SUBMITTED && prevStatus !== TASK_STATUS.SUBMITTED) {
      const unit = await Unit.findByPk(task.unit_id, { transaction: t });
      if (unit && unit.nik_karyawan && unit.nik_karyawan !== actor.id_nik) {
        await createNotification(
          {
            id_nik: unit.nik_karyawan,
            id_task: task.id,
            title: 'Tugas Memerlukan Review',
            body: `Tugas "${task.title}" telah diserahkan untuk direview.`,
            type: 'TASK_SUBMITTED',
          },
          { transaction: t }
        );
      }
    }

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

    if (actorRole === ROLES.KEPALA_UNIT) {
      throw ApiError.forbidden('Kepala Unit hanya dapat melihat/mereview worklog, bukan mengubah worklog');
    }
    if (actorRole === ROLES.STAFF) {
      if (worklog.user_id !== actor.id_nik) {
        throw ApiError.forbidden('Anda hanya dapat mengubah worklog milik Anda sendiri');
      }
      const membership = await ProjectMember.findOne({
        where: { project_id: task.project_id, user_id: actor.id_nik },
        transaction: t,
      });
      if (!membership || membership.membership_role !== 'CONTRIBUTOR') {
        throw ApiError.forbidden('Anda tidak memiliki akses contributor pada project ini');
      }
      if (task.assignee_id !== actor.id_nik && task.created_by !== actor.id_nik) {
        throw ApiError.forbidden('Anda hanya dapat mengubah worklog pada task yang ditugaskan kepada Anda');
      }
    } else if (actorRole !== ROLES.ADMIN) {
      throw ApiError.forbidden('Anda tidak memiliki akses untuk mengubah worklog');
    }
    if (task.status === TASK_STATUS.APPROVED || worklog.approval_status === WORKLOG_APPROVAL_STATUS.APPROVED) {
      throw ApiError.forbidden('Worklog atau task yang sudah disetujui tidak dapat diubah');
    }

    const nextDate = payload.work_date || worklog.work_date;
    const nextDuration = payload.duration_minutes ?? worklog.duration_minutes;
    const isRoutine = await isRoutineTask(task, t);
    if (isRoutine) {
      if (nextDate !== worklog.work_date) {
        await DailySubtaskCheck.update(
          { worklog_id: null },
          { where: { worklog_id: worklog.id }, transaction: t }
        );
      }
      await ensureDailyChecklist({
        task,
        userId: worklog.user_id,
        workDate: nextDate,
        transaction: t,
      });
    }
    const subtaskProgress = await getSubtaskProgress(task.id, t, {
      workDate: isRoutine ? nextDate : null,
      routine: isRoutine,
    });
    const hasSubtasks = subtaskProgress !== null;
    const nextProgress = hasSubtasks
      ? subtaskProgress
      : (payload.progress_percent ?? worklog.progress_percent);

    // A1: lock progress saat ada subtask; manual hanya bila tidak ada subtask.
    if (!hasSubtasks && payload.progress_percent !== undefined) {
      const prevProgressValue = Number(task.progress_percent || 0);
      if (prevProgressValue >= 100 && nextProgress < 100) {
        throw ApiError.badRequest('Progress tugas sudah 100% dan tidak dapat diturunkan');
      }
      // Saat edit worklog, izinkan nilai sama/lebih tinggi; backend tidak memaksa > kecuali penurunan dari 100.
    }

    const updates = {
      ...payload,
      progress_percent: nextProgress,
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
    if (isRoutine) {
      await DailySubtaskCheck.update(
        { worklog_id: worklog.id },
        {
          where: {
            task_id: task.id,
            work_date: nextDate,
            worklog_id: null,
          },
          transaction: t,
        }
      );
    }
    await recalculateTaskActualMinutes(task.id, t);

    const latestRoutineDate = isRoutine ? await getLatestDailyDate(task.id, t) : null;
    if (
      updates.progress_percent !== undefined &&
      updates.progress_percent !== prevProgress &&
      (!isRoutine || !latestRoutineDate || nextDate >= latestRoutineDate)
    ) {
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

    if (actorRole === ROLES.KEPALA_UNIT) {
      throw ApiError.forbidden('Kepala Unit hanya dapat melihat/mereview worklog, bukan menghapus worklog');
    }
    if (actorRole === ROLES.STAFF) {
      if (worklog.user_id !== actor.id_nik) {
        throw ApiError.forbidden('Anda hanya dapat menghapus worklog milik Anda sendiri');
      }
      if (task) {
        const membership = await ProjectMember.findOne({
          where: { project_id: task.project_id, user_id: actor.id_nik },
          transaction: t,
        });
        if (!membership || membership.membership_role !== 'CONTRIBUTOR') {
          throw ApiError.forbidden('Anda tidak memiliki akses contributor pada project ini');
        }
        if (task.assignee_id !== actor.id_nik && task.created_by !== actor.id_nik) {
          throw ApiError.forbidden('Anda hanya dapat menghapus worklog pada task yang ditugaskan kepada Anda');
        }
      }
    } else if (actorRole !== ROLES.ADMIN) {
      throw ApiError.forbidden('Anda tidak memiliki akses untuk menghapus worklog');
    }
    if (
      worklog.approval_status === WORKLOG_APPROVAL_STATUS.APPROVED ||
      (task && task.status === TASK_STATUS.APPROVED)
    ) {
      throw ApiError.forbidden('Worklog atau task yang sudah disetujui tidak dapat dihapus');
    }

    const taskId = worklog.task_id;
    await DailySubtaskCheck.update(
      { worklog_id: null },
      { where: { worklog_id: worklog.id }, transaction: t }
    );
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

    // Poin 7: notifikasi hasil review worklog ke pemilik worklog.
    if (worklog.user_id && worklog.user_id !== actor.id_nik) {
      const task = await Task.findByPk(worklog.task_id, { attributes: ['id', 'title'], transaction: t });
      const taskTitle = task?.title || 'tugas';
      const isRevision = payload.approval_status === WORKLOG_APPROVAL_STATUS.REVISION;
      await createNotification(
        {
          id_nik: worklog.user_id,
          id_task: worklog.task_id,
          title: isRevision ? 'Worklog Perlu Revisi' : 'Worklog Disetujui',
          body: isRevision
            ? `Worklog pada tugas "${taskTitle}" perlu diperbaiki: ${(payload.review_note || '').trim() || 'Silakan cek catatan review.'}`
            : `Worklog pada tugas "${taskTitle}" telah disetujui oleh ${actor.nama_karyawan || 'Kepala Unit'}.`,
          type: isRevision ? 'WORKLOG_REVISION' : 'WORKLOG_APPROVED',
        },
        { transaction: t }
      );
    }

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
