const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const {
  sequelize,
  Task,
  Subtask,
  Project,
  ProjectMember,
  Unit,
  User,
  Role,
  ActivityTemplate,
  Worklog,
  DailySubtaskCheck,
  ProgressHistory,
  TaskComment,
  TaskAttachment,
  Prioritas,
} = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const {
  TASK_STATUS,
  ALLOWED_TASK_TRANSITIONS,
  COMMENT_TYPE,
} = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { getTodayJakarta, addDaysToDateString } = require('../utils/date');
const { uploadRoot } = require('../middleware/upload');
const { recordActivity } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { getSubtaskProgress } = require('./subtask-progress.service');
const {
  isRoutineTask,
  ensureDailyChecklist,
  getDailyChecklistProgress,
  getLatestDailyDate,
  syncDailyChecklistProgress,
} = require('./daily-checklist.service');

const TASK_LIST_INCLUDE = [
  { model: Project, as: 'project', attributes: ['id', 'name', 'code', 'project_type'] },
  { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
  { model: User, as: 'assignee', attributes: ['id_nik', 'nama_karyawan', 'id_role'] },
  { model: User, as: 'creator', attributes: ['id_nik', 'nama_karyawan'] },
  { model: Prioritas, as: 'prioritasDetail', attributes: ['id_prioritas', 'nama_prioritas', 'urutan', 'batas_sisa_hari'] },
  {
    model: Subtask,
    as: 'subtasks',
    separate: true,
    order: [['sort_order', 'ASC'], ['created_at', 'ASC']],
  },
];

const TASK_DETAIL_INCLUDE = [
  ...TASK_LIST_INCLUDE,
  { model: User, as: 'approver', attributes: ['id_nik', 'nama_karyawan'] },
  { model: ActivityTemplate, as: 'template', attributes: ['id', 'name', 'frequency'] },
  {
    model: Worklog,
    as: 'worklogs',
    separate: true,
    include: [
      { model: User, as: 'user', attributes: ['id_nik', 'nama_karyawan'] },
      { model: DailySubtaskCheck, as: 'dailyChecks' },
    ],
    order: [['work_date', 'DESC'], ['created_at', 'DESC']],
  },
  {
    model: ProgressHistory,
    as: 'progressHistories',
    separate: true,
    include: [
      {
        model: User,
        as: 'actor',
        attributes: ['id_nik', 'nama_karyawan', 'id_role'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
    ],
    order: [['created_at', 'DESC']],
  },
  {
    model: TaskComment,
    as: 'comments',
    separate: true,
    include: [
      {
        model: User,
        as: 'author',
        attributes: ['id_nik', 'nama_karyawan', 'id_role'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
    ],
    order: [['created_at', 'ASC']],
  },
  {
    model: TaskAttachment,
    as: 'attachments',
    separate: true,
    include: [{ model: User, as: 'uploader', attributes: ['id_nik', 'nama_karyawan'] }],
    order: [['created_at', 'DESC']],
  },
];

const getProjectMembership = async (projectId, userId) =>
  ProjectMember.findOne({ where: { project_id: projectId, user_id: userId } });

const assertProjectMemberForStaff = async (projectId, actor, { write = false } = {}) => {
  const membership = await getProjectMembership(projectId, actor.id_nik);
  if (!membership) {
    throw ApiError.forbidden('Anda bukan anggota project ini');
  }
  if (write && membership.membership_role !== 'CONTRIBUTOR') {
    throw ApiError.forbidden('Role anggota project Anda hanya dapat melihat project ini');
  }
  return membership;
};

const assertTaskAccess = async (task, actor, { write = false, review = false } = {}) => {
  const actorRole = getRoleName(actor);
  if (actorRole === ROLES.ADMIN) {
    return;
  }

  if (!actor.id_unit || task.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda tidak memiliki akses terhadap task unit lain');
  }

  if (review) {
    if (actorRole !== ROLES.KEPALA_UNIT) {
      throw ApiError.forbidden('Hanya Kepala Unit atau Admin yang dapat menyetujui atau meminta revisi');
    }
    return;
  }

  if (actorRole === ROLES.STAFF) {
    await assertProjectMemberForStaff(task.project_id, actor, { write });

    const isOwner = task.assignee_id === actor.id_nik || task.created_by === actor.id_nik;
    if (write && !isOwner) {
      throw ApiError.forbidden('Anda hanya dapat mengakses task yang ditugaskan kepada Anda');
    }
    if (write && task.status === TASK_STATUS.APPROVED) {
      throw ApiError.forbidden('Task yang sudah disetujui tidak dapat diubah kecuali dibuka kembali ke Revisi oleh Kepala Unit');
    }
  }
};

const syncSubtaskProgress = async (
  task,
  actorId,
  transaction,
  note,
  { recordUnchanged = false } = {},
) => {
  const nextProgress = await getSubtaskProgress(task.id, transaction);
  if (nextProgress === null) return null;

  const previousProgress = Number(task.progress_percent || 0);
  if (nextProgress !== previousProgress) {
    await task.update({ progress_percent: nextProgress }, { transaction });
  }

  if (nextProgress !== previousProgress || recordUnchanged) {
    await ProgressHistory.create(
      {
        task_id: task.id,
        actor_id: actorId,
        activity_type: 'SUBTASK_PROGRESS',
        previous_status: task.status,
        new_status: task.status,
        previous_progress: previousProgress,
        new_progress: nextProgress,
        note,
      },
      { transaction }
    );
  }

  return nextProgress;
};

const buildTaskListWhere = (query, actor) => {
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.project_id) where.project_id = query.project_id;
  if (query.status) where.status = query.status;
  if (query.work_mode) where.work_mode = query.work_mode;
  if (query.priority) where.priority = query.priority;

  if (getRoleName(actor) === ROLES.STAFF) {
    // Tanpa project_id, Staff tetap hanya melihat task miliknya.
    // Dengan project_id, akses project dicek di listTasks (harus anggota project).
    if (!query.project_id) {
      where[Op.or] = [{ assignee_id: actor.id_nik }, { created_by: actor.id_nik }];
    }
  } else {
    if (query.assignee_id) where.assignee_id = query.assignee_id;
    if (query.only_mine) where.assignee_id = actor.id_nik;
  }

  const today = getTodayJakarta();
  if (query.overdue === true) {
    where.deadline = { [Op.lt]: today };
    where.status = query.status || { [Op.ne]: TASK_STATUS.APPROVED };
  } else if (query.due_soon_days) {
    const limitDate = addDaysToDateString(today, query.due_soon_days);
    where.deadline = { [Op.gte]: today, [Op.lte]: limitDate };
    where.status = query.status || { [Op.ne]: TASK_STATUS.APPROVED };
  }

  if (query.search) {
    where[Op.and] = where[Op.and] || [];
    where[Op.and].push({
      [Op.or]: [
        { title: { [Op.iLike]: `%${query.search}%` } },
        { description: { [Op.iLike]: `%${query.search}%` } },
        { target: { [Op.iLike]: `%${query.search}%` } },
      ],
    });
  }

  return where;
};

const listTasks = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['created_at', 'updated_at', 'deadline', 'priority', 'status', 'progress_percent', 'title'],
    'created_at'
  );

  const actorRole = getRoleName(actor);
  if (actorRole === ROLES.STAFF && query.project_id) {
    const project = await Project.findByPk(query.project_id, { attributes: ['id', 'unit_id'] });
    if (!project) throw ApiError.notFound('Project tidak ditemukan');
    if (!actor.id_unit || project.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak memiliki akses terhadap task unit lain');
    }
    await assertProjectMemberForStaff(project.id, actor, { write: false });
  }

  const where = buildTaskListWhere(query, actor);
  const { count, rows } = await Task.findAndCountAll({
    where,
    include: TASK_LIST_INCLUDE,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });

  return {
    items: rows,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getRevisionTasks = async (query, actor) => {
  return listTasks({ ...query, status: TASK_STATUS.REVISION }, actor);
};

const getTaskById = async (id, actor) => {
  const task = await Task.findByPk(id, { include: TASK_DETAIL_INCLUDE });
  if (!task) {
    throw ApiError.notFound('Task tidak ditemukan');
  }
  await assertTaskAccess(task, actor);
  return task;
};

// Poin 8: idempotency best-effort in-memory (tanpa schema). Cukup untuk double-submit/retry cepat.
const bulkCreateCache = new Map();
const BULK_CREATE_CACHE_TTL_MS = 5 * 60 * 1000;
const getBulkCache = (key) => {
  if (!key) return null;
  const entry = bulkCreateCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) { bulkCreateCache.delete(key); return null; }
  return entry.value;
};
const setBulkCache = (key, value) => {
  if (!key) return;
  bulkCreateCache.set(key, { value, expiresAt: Date.now() + BULK_CREATE_CACHE_TTL_MS });
  // bersihkan entri lama sederhana
  if (bulkCreateCache.size > 200) {
    const now = Date.now();
    for (const [k,v] of bulkCreateCache.entries()) { if (v.expiresAt < now) bulkCreateCache.delete(k); }
  }
};

const createTask = async (payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  const createdTaskId = await sequelize.transaction(async (t) => {
    const project = await Project.findByPk(payload.project_id, { transaction: t });
    if (!project) {
      throw ApiError.notFound('Project tidak ditemukan');
    }

    if (actorRole !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak dapat membuat task pada project unit lain');
    }

    if (actorRole === ROLES.STAFF) {
      await assertProjectMemberForStaff(project.id, actor, { write: true });
    }

    if (payload.start_date && payload.deadline && payload.deadline < payload.start_date) {
      throw ApiError.badRequest('Deadline task tidak boleh lebih awal dari tanggal mulai');
    }

    if (payload.template_id) {
      const template = await ActivityTemplate.findByPk(payload.template_id, { transaction: t });
      if (!template) throw ApiError.notFound('Template aktivitas tidak ditemukan');
      if (template.unit_id !== null && template.unit_id !== project.unit_id) {
        throw ApiError.badRequest('Template aktivitas tidak sesuai dengan unit kerja project');
      }
    }

    let assigneeId = payload.assignee_id || null;
    if (actorRole === ROLES.STAFF) {
      assigneeId = actor.id_nik;
    } else if (assigneeId) {
      const assignee = await User.findByPk(assigneeId, {
        include: [{ model: Role, as: 'role' }],
        transaction: t,
      });
      if (!assignee) {
        throw ApiError.badRequest('Penanggung jawab tidak ditemukan atau nonaktif');
      }
      if (assignee.id_unit !== project.unit_id && getRoleName(assignee) !== ROLES.ADMIN) {
        throw ApiError.badRequest('Penanggung jawab harus berasal dari unit kerja yang sama dengan project');
      }
    }

    const priorityToId = {
      CRITICAL: 'P-01',
      HIGH: 'P-02',
      MEDIUM: 'P-03',
      LOW: 'P-04',
    };
    const idToPriority = {
      'P-01': 'CRITICAL',
      'P-02': 'HIGH',
      'P-03': 'MEDIUM',
      'P-04': 'LOW',
    };
    const idPrioritas = payload.id_prioritas || priorityToId[payload.priority] || 'P-03';
    const finalPriority = payload.priority || idToPriority[idPrioritas] || 'MEDIUM';
    const initialProgress =
      Array.isArray(payload.subtasks) && payload.subtasks.length > 0
        ? 0
        : payload.progress_percent;

    const task = await Task.create(
      {
        project_id: project.id,
        unit_id: project.unit_id,
        id_prioritas: idPrioritas,
        template_id: payload.template_id || null,
        assignee_id: assigneeId,
        created_by: actor.id_nik,
        title: payload.title,
        description: payload.description || null,
        target: payload.target || null,
        work_mode: payload.work_mode || project.project_type,
        priority: finalPriority,
        status: payload.status,
        progress_percent: initialProgress,
        estimated_minutes: payload.estimated_minutes ?? 0,
        actual_duration_minutes: 0,
        start_date: payload.start_date || null,
        deadline: payload.deadline || null,
      },
      { transaction: t }
    );

    if (Array.isArray(payload.subtasks) && payload.subtasks.length > 0) {
      await Subtask.bulkCreate(
        payload.subtasks.map((st, idx) => ({
          task_id: task.id,
          title: st.title,
          sort_order: st.sort_order ?? idx,
          created_by: actor.id_nik,
        })),
        { transaction: t }
      );
    }

    await ProgressHistory.create(
      {
        task_id: task.id,
        actor_id: actor.id_nik,
        previous_status: null,
        new_status: task.status,
        previous_progress: null,
        new_progress: task.progress_percent,
        note: 'Task dibuat',
      },
      { transaction: t }
    );

    await recordActivity({
      userId: actor.id_nik,
      action: 'TASK_CREATED',
      entityType: 'task',
      entityId: task.id,
      metadata: { title: task.title, project_id: project.id, assignee_id: assigneeId },
      ipAddress,
      transaction: t,
    });

    // Pastikan PIC yang dipilih otomatis menjadi anggota project (contributor) agar project/task terlihat.
    if (assigneeId && project.id) {
      const existingMember = await ProjectMember.findOne({
        where: { project_id: project.id, user_id: assigneeId },
        transaction: t,
      });
      if (!existingMember) {
        await ProjectMember.create(
          { project_id: project.id, user_id: assigneeId, membership_role: 'CONTRIBUTOR' },
          { transaction: t }
        );
      }
    }

    // Poin 7: notifikasi penugasan task ke assignee (bukan ke diri sendiri).
    if (assigneeId && assigneeId !== actor.id_nik) {
      await createNotification(
        {
          id_nik: assigneeId,
          id_task: task.id,
          title: 'Penugasan Tugas Baru',
          body: `Anda ditugaskan pada tugas "${task.title}" oleh ${actor.nama_karyawan || 'atasan Anda'}.`,
          type: 'TASK_ASSIGNED',
        },
        { transaction: t }
      );
    }

    return task.id;
  });

  return Task.findByPk(createdTaskId, { include: TASK_DETAIL_INCLUDE });
};

/**
 * Poin 8: Buat satu task terpisah per PIC (assignee).
 * - Tanpa assignee_ids => 1 task tanpa PIC (perilaku existing).
 * - Dengan assignee_ids => 1 task per PIC, diproses per item (partial success).
 * - client_request_id (opsional) => best-effort idempotency in-memory untuk double-submit.
 */
const createTasksBulk = async (payload, actor, ipAddress = null) => {
  const clientRequestId = payload.client_request_id ? String(payload.client_request_id).trim() : null;
  const cacheKey = clientRequestId ? `${actor.id_nik}:${clientRequestId}` : null;
  const cached = getBulkCache(cacheKey);
  if (cached) return { ...cached, idempotent_replay: true };

  const rawIds = Array.isArray(payload.assignee_ids) ? payload.assignee_ids : [];
  let uniqueIds = Array.from(new Set(rawIds.filter(Boolean)));
  // Staff hanya boleh membuat task untuk dirinya sendiri.
  const actorRole = getRoleName(actor);
  if (actorRole === ROLES.STAFF) {
    uniqueIds = uniqueIds.length > 0 ? [actor.id_nik] : [];
  }

  // Tidak ada PIC => satu task seperti biasa
  if (uniqueIds.length === 0) {
    const task = await createTask({ ...payload, assignee_id: payload.assignee_id || null }, actor, ipAddress);
    const result = {
      mode: 'SINGLE',
      created_count: 1,
      failed_count: 0,
      created: [{ assignee_id: task.assignee_id || null, task }],
      failed: [],
    };
    setBulkCache(cacheKey, result);
    return result;
  }

  const created = [];
  const failed = [];
  for (const assigneeId of uniqueIds) {
    try {
      const task = await createTask({ ...payload, assignee_id: assigneeId }, actor, ipAddress);
      created.push({ assignee_id: assigneeId, task });
    } catch (err) {
      failed.push({
        assignee_id: assigneeId,
        message: err?.message || 'Gagal membuat tugas',
        code: err?.code || 'TASK_CREATE_FAILED',
      });
    }
  }

  const result = {
    mode: 'BULK_PER_ASSIGNEE',
    created_count: created.length,
    failed_count: failed.length,
    created,
    failed,
  };
  // Cache hanya hasil final (termasuk partial) agar double-submit identik tidak menduplikasi.
  setBulkCache(cacheKey, result);
  return result;
};

const updateTask = async (id, payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  await sequelize.transaction(async (t) => {
    const task = await Task.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) {
      throw ApiError.notFound('Task tidak ditemukan');
    }

    await assertTaskAccess(task, actor, { write: true });
    const prevAssigneeId = task.assignee_id;

    if (payload.assignee_id !== undefined) {
      if (actorRole === ROLES.STAFF && payload.assignee_id !== actor.id_nik) {
        throw ApiError.forbidden('Staff tidak dapat mengalihkan penanggung jawab task ke pengguna lain');
      }
      if (payload.assignee_id) {
        const assignee = await User.findByPk(payload.assignee_id, {
          include: [{ model: Role, as: 'role' }],
          transaction: t,
        });
        if (!assignee) {
          throw ApiError.badRequest('Penanggung jawab tidak ditemukan atau nonaktif');
        }
        if (assignee.id_unit !== task.unit_id && getRoleName(assignee) !== ROLES.ADMIN) {
          throw ApiError.badRequest('Penanggung jawab harus berasal dari unit kerja yang sama');
        }
      }
    }

    const nextStart = payload.start_date !== undefined ? payload.start_date : task.start_date;
    const nextDeadline = payload.deadline !== undefined ? payload.deadline : task.deadline;
    if (nextStart && nextDeadline && nextDeadline < nextStart) {
      throw ApiError.badRequest('Deadline task tidak boleh lebih awal dari tanggal mulai');
    }

    const prevProgress = task.progress_percent;
    await task.update(payload, { transaction: t });

    if (payload.progress_percent !== undefined && payload.progress_percent !== prevProgress) {
      await ProgressHistory.create(
        {
          task_id: task.id,
          actor_id: actor.id_nik,
          previous_status: task.status,
          new_status: task.status,
          previous_progress: prevProgress,
          new_progress: payload.progress_percent,
          note: 'Pembaruan persentase progres task',
        },
        { transaction: t }
      );
    }

    await recordActivity({
      userId: actor.id_nik,
      action: 'TASK_UPDATED',
      entityType: 'task',
      entityId: task.id,
      metadata: payload,
      ipAddress,
      transaction: t,
    });

    // Poin 7: notifikasi saat assignee berubah.
    if (
      payload.assignee_id !== undefined &&
      payload.assignee_id &&
      payload.assignee_id !== prevAssigneeId &&
      payload.assignee_id !== actor.id_nik
    ) {
      await createNotification(
        {
          id_nik: payload.assignee_id,
          id_task: task.id,
          title: 'Penugasan Tugas Baru',
          body: `Anda ditugaskan pada tugas "${task.title}" oleh ${actor.nama_karyawan || 'atasan Anda'}.`,
          type: 'TASK_ASSIGNED',
        },
        { transaction: t }
      );
    }
  });

  return Task.findByPk(id, { include: TASK_DETAIL_INCLUDE });
};

const changeTaskStatus = async (id, payload, actor, ipAddress = null) => {
  await sequelize.transaction(async (t) => {
    const task = await Task.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) {
      throw ApiError.notFound('Task tidak ditemukan');
    }

    const nextStatus = payload.status;
    if (nextStatus === task.status) {
      throw ApiError.badRequest(`Task sudah berstatus ${task.status}`);
    }

    const isApprovalOrRevisionAction =
      nextStatus === TASK_STATUS.APPROVED ||
      (nextStatus === TASK_STATUS.REVISION &&
        [TASK_STATUS.SUBMITTED, TASK_STATUS.APPROVED].includes(task.status));

    await assertTaskAccess(task, actor, {
      write: !isApprovalOrRevisionAction,
      review: isApprovalOrRevisionAction,
    });

    const allowedNext = ALLOWED_TASK_TRANSITIONS[task.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      throw ApiError.badRequest(
        `Transisi status dari ${task.status} ke ${nextStatus} tidak diizinkan`,
        { current_status: task.status, allowed_next: allowedNext },
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (nextStatus === TASK_STATUS.REVISION && (!payload.note || !payload.note.trim())) {
      throw ApiError.badRequest('Catatan revisi wajib diisi saat mengembalikan task ke status REVISION');
    }

    const isRoutine = await isRoutineTask(task, t);
    if ([TASK_STATUS.SUBMITTED, TASK_STATUS.APPROVED].includes(nextStatus)) {
      let routineSummary = isRoutine
        ? await getDailyChecklistProgress(task.id, { transaction: t })
        : null;
      if (isRoutine && !routineSummary) {
        await ensureDailyChecklist({
          task,
          userId: task.assignee_id || actor.id_nik,
          workDate: getTodayJakarta(),
          transaction: t,
        });
        routineSummary = await getDailyChecklistProgress(task.id, { transaction: t });
      }
      const totalSubtasks = isRoutine
        ? (routineSummary?.total || 0)
        : await Subtask.count({ where: { task_id: id }, transaction: t });
      if (totalSubtasks > 0) {
        const completedSubtasks = isRoutine
          ? (routineSummary?.completed || 0)
          : await Subtask.count({
              where: { task_id: id, is_completed: true },
              transaction: t,
            });
        if (completedSubtasks < totalSubtasks) {
          throw ApiError.badRequest(
            `Semua subtask harus selesai sebelum tugas ${nextStatus === TASK_STATUS.SUBMITTED ? 'dikirim untuk persetujuan' : 'disetujui'} (${completedSubtasks}/${totalSubtasks} selesai)`,
            { completed_subtasks: completedSubtasks, total_subtasks: totalSubtasks },
            'SUBTASKS_INCOMPLETE'
          );
        }
      }
    }

    const prevStatus = task.status;
    const prevProgress = task.progress_percent;
    const subtaskProgress = await getSubtaskProgress(task.id, t, { routine: isRoutine });
    // A1: bila ada subtask, progress otomatis dari subtask (bukan manual).
    const nextProgress =
      subtaskProgress !== null
        ? subtaskProgress
        : payload.progress_percent !== undefined
          ? payload.progress_percent
          : nextStatus === TASK_STATUS.APPROVED && prevProgress < 100
            ? 100
            : prevProgress;

    const updates = {
      status: nextStatus,
      progress_percent: nextProgress,
    };

    if (payload.result_summary !== undefined) {
      updates.result_summary = payload.result_summary;
    }

    if (nextStatus === TASK_STATUS.SUBMITTED) {
      updates.submitted_at = new Date();
    } else if (nextStatus === TASK_STATUS.APPROVED) {
      updates.approved_at = new Date();
      updates.approved_by = actor.id_nik;
    } else if (nextStatus === TASK_STATUS.REVISION) {
      updates.revision_count = task.revision_count + 1;
      updates.last_revision_note = payload.note.trim();
      updates.approved_at = null;
      updates.approved_by = null;
    }

    await task.update(updates, { transaction: t });

    await ProgressHistory.create(
      {
        task_id: task.id,
        actor_id: actor.id_nik,
        previous_status: prevStatus,
        new_status: nextStatus,
        previous_progress: prevProgress,
        new_progress: nextProgress,
        note: payload.note || `Perubahan status ${prevStatus} -> ${nextStatus}`,
      },
      { transaction: t }
    );

    if (payload.note || nextStatus === TASK_STATUS.APPROVED) {
      const commentType =
        nextStatus === TASK_STATUS.REVISION
          ? COMMENT_TYPE.REVISION
          : nextStatus === TASK_STATUS.APPROVED
            ? COMMENT_TYPE.APPROVAL
            : COMMENT_TYPE.NOTE;

      await TaskComment.create(
        {
          task_id: task.id,
          user_id: actor.id_nik,
          comment_type: commentType,
          content: payload.note ? payload.note.trim() : 'Task disetujui',
        },
        { transaction: t }
      );
    }

    await recordActivity({
      userId: actor.id_nik,
      action: 'TASK_STATUS_CHANGED',
      entityType: 'task',
      entityId: task.id,
      metadata: { from: prevStatus, to: nextStatus, note: payload.note || null },
      ipAddress,
      transaction: t,
    });

    // Notifikasi alur persetujuan
    if (nextStatus === TASK_STATUS.SUBMITTED) {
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
    } else if (nextStatus === TASK_STATUS.APPROVED && task.assignee_id && task.assignee_id !== actor.id_nik) {
      await createNotification(
        {
          id_nik: task.assignee_id,
          id_task: task.id,
          title: 'Tugas Disetujui',
          body: `Tugas "${task.title}" telah disetujui oleh Kepala Unit.`,
          type: 'TASK_APPROVED',
        },
        { transaction: t }
      );
    } else if (nextStatus === TASK_STATUS.REVISION && task.assignee_id && task.assignee_id !== actor.id_nik) {
      await createNotification(
        {
          id_nik: task.assignee_id,
          id_task: task.id,
          title: 'Tugas Memerlukan Revisi',
          body: `Tugas "${task.title}" memerlukan perbaikan: ${payload.note}`,
          type: 'TASK_REVISION',
        },
        { transaction: t }
      );
    }
  });

  return Task.findByPk(id, { include: TASK_DETAIL_INCLUDE });
};

const deleteTask = async (id, actor, ipAddress = null) => {
  const task = await Task.findByPk(id);
  if (!task) {
    throw ApiError.notFound('Task tidak ditemukan');
  }
  await assertTaskAccess(task, actor, { write: true });
  if (getRoleName(actor) === ROLES.STAFF && task.status !== TASK_STATUS.DRAFT) {
    throw ApiError.forbidden('Staff hanya dapat menghapus task yang masih berstatus DRAFT');
  }
  await task.destroy();
  await recordActivity({
    userId: actor.id_nik,
    action: 'TASK_DELETED',
    entityType: 'task',
    entityId: id,
    ipAddress,
  });
};

const addSubtask = async (taskId, payload, actor) => {
  return sequelize.transaction(async (t) => {
    const task = await Task.findByPk(taskId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) throw ApiError.notFound('Task tidak ditemukan');
    await assertTaskAccess(task, actor, { write: true });

    const subtask = await Subtask.create(
      {
        task_id: task.id,
        title: payload.title,
        sort_order: payload.sort_order ?? 0,
        created_by: actor.id_nik,
      },
      { transaction: t }
    );
    await syncSubtaskProgress(
      task,
      actor.id_nik,
      t,
      `Subtask ditambahkan: ${subtask.title}`
    );
    return subtask;
  });
};

const updateSubtask = async (taskId, subtaskId, payload, actor) => {
  return sequelize.transaction(async (t) => {
    const task = await Task.findByPk(taskId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) throw ApiError.notFound('Task tidak ditemukan');
    await assertTaskAccess(task, actor, { write: true });

    const subtask = await Subtask.findOne({
      where: { id: subtaskId, task_id: taskId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!subtask) throw ApiError.notFound('Subtask tidak ditemukan');

    const completionChanged =
      payload.is_completed !== undefined &&
      Boolean(payload.is_completed) !== Boolean(subtask.is_completed);
    const updates = { ...payload };
    if (completionChanged) {
      updates.completed_by = payload.is_completed ? actor.id_nik : null;
      updates.completed_at = payload.is_completed ? new Date() : null;
    }

    await subtask.update(updates, { transaction: t });
    if (completionChanged) {
      await syncSubtaskProgress(
        task,
        actor.id_nik,
        t,
        `${payload.is_completed ? 'Subtask selesai' : 'Subtask dibuka kembali'}: ${subtask.title}`,
        { recordUnchanged: true }
      );
    }
    return subtask;
  });
};

const deleteSubtask = async (taskId, subtaskId, actor) => {
  return sequelize.transaction(async (t) => {
    const task = await Task.findByPk(taskId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) throw ApiError.notFound('Task tidak ditemukan');
    await assertTaskAccess(task, actor, { write: true });

    const subtask = await Subtask.findOne({
      where: { id: subtaskId, task_id: taskId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!subtask) throw ApiError.notFound('Subtask tidak ditemukan');

    const title = subtask.title;
    const isRoutine = await isRoutineTask(task, t);
    if (isRoutine) {
      // Bersihkan instance harian tanggal berjalan/maju yang belum selesai SEBELUM
      // template dihapus (FK ON DELETE SET NULL akan mengosongkan template_subtask_id).
      // Riwayat checklist tanggal lalu tetap dipertahankan.
      await DailySubtaskCheck.destroy({
        where: {
          task_id: task.id,
          template_subtask_id: subtask.id,
          is_completed: false,
          work_date: { [Op.gte]: getTodayJakarta() },
        },
        transaction: t,
      });
    }
    await subtask.destroy({ transaction: t });
    await syncSubtaskProgress(
      task,
      actor.id_nik,
      t,
      `Subtask dihapus: ${title}`
    );
  });
};

const addComment = async (taskId, payload, actor) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw ApiError.notFound('Task tidak ditemukan');
  await assertTaskAccess(task, actor);

  const comment = await TaskComment.create({
    task_id: task.id,
    user_id: actor.id_nik,
    comment_type: payload.comment_type,
    content: payload.content,
  });

  return TaskComment.findByPk(comment.id, {
    include: [
      {
        model: User,
        as: 'author',
        attributes: ['id_nik', 'nama_karyawan', 'id_role'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
    ],
  });
};

const getProgressHistory = async (taskId, actor) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw ApiError.notFound('Task tidak ditemukan');
  await assertTaskAccess(task, actor);

  return ProgressHistory.findAll({
    where: { task_id: taskId },
    include: [
      {
        model: User,
        as: 'actor',
        attributes: ['id_nik', 'nama_karyawan', 'id_role'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
    ],
    order: [['created_at', 'DESC']],
  });
};

const addAttachment = async (taskId, file, worklogId, actor) => {
  if (!file) {
    throw ApiError.badRequest('File lampiran wajib diunggah');
  }
  const task = await Task.findByPk(taskId);
  if (!task) {
    fs.unlink(path.join(uploadRoot, file.filename), () => {});
    throw ApiError.notFound('Task tidak ditemukan');
  }

  try {
    await assertTaskAccess(task, actor, { write: true });
    if (worklogId) {
      const worklog = await Worklog.findOne({ where: { id: worklogId, task_id: taskId } });
      if (!worklog) {
        throw ApiError.badRequest('worklog_id tidak ditemukan pada task ini');
      }
    }
  } catch (err) {
    fs.unlink(path.join(uploadRoot, file.filename), () => {});
    throw err;
  }

  return TaskAttachment.create({
    task_id: taskId,
    worklog_id: worklogId || null,
    uploaded_by: actor.id_nik,
    original_name: file.originalname,
    stored_name: file.filename,
    mime_type: file.mimetype,
    size_bytes: file.size,
  });
};

const getAttachmentForDownload = async (taskId, attachmentId, actor) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw ApiError.notFound('Task tidak ditemukan');
  await assertTaskAccess(task, actor);

  const attachment = await TaskAttachment.findOne({ where: { id: attachmentId, task_id: taskId } });
  if (!attachment) throw ApiError.notFound('Lampiran tidak ditemukan');

  const filePath = path.join(uploadRoot, attachment.stored_name);
  if (!fs.existsSync(filePath)) {
    throw ApiError.notFound('Berkas fisik lampiran tidak ditemukan di server');
  }

  return { attachment, filePath };
};

const deleteAttachment = async (taskId, attachmentId, actor) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw ApiError.notFound('Task tidak ditemukan');
  await assertTaskAccess(task, actor, { write: true });

  const attachment = await TaskAttachment.findOne({ where: { id: attachmentId, task_id: taskId } });
  if (!attachment) throw ApiError.notFound('Lampiran tidak ditemukan');

  if (getRoleName(actor) === ROLES.STAFF && attachment.uploaded_by !== actor.id_nik) {
    throw ApiError.forbidden('Staff hanya dapat menghapus lampiran yang diunggah sendiri');
  }

  const filePath = path.join(uploadRoot, attachment.stored_name);
  await attachment.destroy();
  fs.unlink(filePath, () => {});
};

const getDailyChecklist = async (taskId, query, actor) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw ApiError.notFound('Task tidak ditemukan');
  await assertTaskAccess(task, actor);

  const workDate = query.work_date || getTodayJakarta();
  const isRoutine = await isRoutineTask(task);
  if (!isRoutine) {
    return { is_routine: false, work_date: workDate, items: [], progress_percent: null };
  }

  const userId =
    getRoleName(actor) === ROLES.STAFF
      ? actor.id_nik
      : query.user_id || task.assignee_id || actor.id_nik;

  return sequelize.transaction(async (t) => {
    const items = await ensureDailyChecklist({
      task,
      userId,
      workDate,
      transaction: t,
    });
    const summary = await getDailyChecklistProgress(task.id, { workDate, transaction: t });
    const progressPercent = summary ? summary.progress_percent : null;
    const latestDate = await getLatestDailyDate(task.id, t);
    if (
      progressPercent !== null &&
      (!latestDate || workDate >= latestDate) &&
      progressPercent !== Number(task.progress_percent || 0)
    ) {
      await task.update({ progress_percent: progressPercent }, { transaction: t });
    }
    return {
      is_routine: true,
      work_date: workDate,
      items,
      progress_percent: progressPercent,
    };
  });
};

const updateDailySubtaskCheck = async (taskId, checkId, payload, actor) => {
  return sequelize.transaction(async (t) => {
    const task = await Task.findByPk(taskId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!task) throw ApiError.notFound('Task tidak ditemukan');
    await assertTaskAccess(task, actor, { write: true });

    const check = await DailySubtaskCheck.findOne({
      where: { id: checkId, task_id: taskId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!check) throw ApiError.notFound('Item checklist harian tidak ditemukan');
    if (getRoleName(actor) === ROLES.STAFF && check.user_id !== actor.id_nik) {
      throw ApiError.forbidden('Anda hanya dapat mengubah checklist harian milik Anda sendiri');
    }

    const completionChanged =
      payload.is_completed !== undefined &&
      Boolean(payload.is_completed) !== Boolean(check.is_completed);
    const updates = {};
    if (payload.is_completed !== undefined) {
      updates.is_completed = Boolean(payload.is_completed);
    }
    if (completionChanged) {
      updates.completed_by = updates.is_completed ? actor.id_nik : null;
      updates.completed_at = updates.is_completed ? new Date() : null;
    }
    await check.update(updates, { transaction: t });

    const latestDate = await getLatestDailyDate(task.id, t);
    if (latestDate === check.work_date) {
      await syncDailyChecklistProgress(
        task,
        actor.id_nik,
        t,
        `${updates.is_completed ? 'Item checklist harian selesai' : 'Item checklist harian dibuka kembali'}: ${check.title}`
      );
    }
    return check;
  });
};

module.exports = {
  assertTaskAccess,
  listTasks,
  getRevisionTasks,
  getTaskById,
  createTask,
  createTasksBulk,
  updateTask,
  changeTaskStatus,
  deleteTask,
  addSubtask,
  updateSubtask,
  deleteSubtask,
  getDailyChecklist,
  updateDailySubtaskCheck,
  addComment,
  getProgressHistory,
  addAttachment,
  getAttachmentForDownload,
  deleteAttachment,
};

