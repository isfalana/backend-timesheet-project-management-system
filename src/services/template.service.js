const { Op } = require('sequelize');
const { sequelize, ActivityTemplate, Unit, User, Role, Project, Task, ProgressHistory, ProjectMember } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS, WORK_MODE } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');
const { createNotification } = require('./notification.service');

const TEMPLATE_INCLUDE = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id_unit', 'nama_unit'],
  },
  {
    model: User,
    as: 'creator',
    attributes: ['id_nik', 'nama_karyawan', 'id_role'],
    include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
  },
];

const listTemplates = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['name', 'frequency', 'created_at', 'default_duration_minutes'],
    'name'
  );

  const actorRole = getRoleName(actor);
  const includeGlobal = query.include_global !== false;
  const where = {};

  if (actorRole === ROLES.ADMIN) {
    if (query.unit_id) {
      where[Op.or] = includeGlobal
        ? [{ unit_id: query.unit_id }, { unit_id: null }]
        : [{ unit_id: query.unit_id }];
    }
  } else {
    const scopedUnitId = resolveUnitScope(actor, query.unit_id);
    where[Op.or] = includeGlobal
      ? [{ unit_id: scopedUnitId }, { unit_id: null }]
      : [{ unit_id: scopedUnitId }];
    where.is_active = true;
  }

  if (query.is_active !== undefined && actorRole === ROLES.ADMIN) {
    where.is_active = query.is_active;
  }
  if (query.frequency) where.frequency = query.frequency;
  if (query.search) {
    where.name = { [Op.iLike]: `%${query.search}%` };
  }

  const { count, rows } = await ActivityTemplate.findAndCountAll({
    where,
    include: TEMPLATE_INCLUDE,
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

const getTemplateById = async (id, actor) => {
  const template = await ActivityTemplate.findByPk(id, { include: TEMPLATE_INCLUDE });
  if (!template) {
    throw ApiError.notFound('Template aktivitas tidak ditemukan');
  }
  if (getRoleName(actor) !== ROLES.ADMIN && template.unit_id !== null && template.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Template aktivitas ini milik unit lain');
  }
  return template;
};

const createTemplate = async (payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  let targetUnitId = payload.unit_id ?? null;

  if (actorRole === ROLES.KEPALA_UNIT) {
    if (!actor.id_unit) {
      throw ApiError.forbidden('Akun Kepala Unit belum terikat unit kerja');
    }
    if (payload.unit_id && payload.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Kepala Unit hanya dapat membuat template untuk unitnya sendiri');
    }
    targetUnitId = actor.id_unit;
  } else if (targetUnitId) {
    const unit = await Unit.findByPk(targetUnitId);
    if (!unit) throw ApiError.notFound('Unit kerja tidak ditemukan');
  }

  const template = await ActivityTemplate.create({
    unit_id: targetUnitId,
    name: payload.name,
    description: payload.description || null,
    default_target: payload.default_target || null,
    default_duration_minutes: payload.default_duration_minutes,
    frequency: payload.frequency,
    is_active: payload.is_active !== undefined ? payload.is_active : true,
    created_by: actor.id_nik,
  });

  await recordActivity({
    userId: actor.id_nik,
    action: 'TEMPLATE_CREATED',
    entityType: 'activity_template',
    entityId: template.id,
    metadata: { name: template.name, unit_id: template.unit_id },
    ipAddress,
  });

  return ActivityTemplate.findByPk(template.id, { include: TEMPLATE_INCLUDE });
};

const updateTemplate = async (id, payload, actor, ipAddress = null) => {
  const template = await ActivityTemplate.findByPk(id);
  if (!template) {
    throw ApiError.notFound('Template aktivitas tidak ditemukan');
  }

  if (getRoleName(actor) === ROLES.KEPALA_UNIT) {
    if (template.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda hanya dapat mengubah template milik unit Anda');
    }
    if (payload.unit_id !== undefined && payload.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Kepala Unit tidak dapat memindahkan template ke unit lain atau global');
    }
  } else if (payload.unit_id) {
    const unit = await Unit.findByPk(payload.unit_id);
    if (!unit) throw ApiError.notFound('Unit kerja tidak ditemukan');
  }

  await template.update(payload);

  await recordActivity({
    userId: actor.id_nik,
    action: 'TEMPLATE_UPDATED',
    entityType: 'activity_template',
    entityId: template.id,
    metadata: payload,
    ipAddress,
  });

  return ActivityTemplate.findByPk(template.id, { include: TEMPLATE_INCLUDE });
};

const deleteTemplate = async (id, actor, ipAddress = null) => {
  const template = await ActivityTemplate.findByPk(id);
  if (!template) {
    throw ApiError.notFound('Template aktivitas tidak ditemukan');
  }
  if (getRoleName(actor) === ROLES.KEPALA_UNIT && template.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda hanya dapat menghapus template milik unit Anda');
  }
  await template.destroy();
  await recordActivity({
    userId: actor.id_nik,
    action: 'TEMPLATE_DELETED',
    entityType: 'activity_template',
    entityId: id,
    ipAddress,
  });
};

const createTaskFromTemplate = async (templateId, payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  return sequelize.transaction(async (t) => {
    const template = await ActivityTemplate.findByPk(templateId, { transaction: t });
    if (!template || !template.is_active) {
      throw ApiError.notFound('Template aktivitas tidak ditemukan atau nonaktif');
    }
    if (actorRole !== ROLES.ADMIN && template.unit_id !== null && template.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak memiliki akses menggunakan template unit lain');
    }

    const project = await Project.findByPk(payload.project_id, { transaction: t });
    if (!project) {
      throw ApiError.notFound('Project tidak ditemukan');
    }
    if (actorRole !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
      throw ApiError.forbidden('Anda tidak memiliki akses membuat task di unit lain');
    }
    if (template.unit_id !== null && template.unit_id !== project.unit_id) {
      throw ApiError.badRequest('Template unit tidak cocok dengan unit project tujuan');
    }

    if (actorRole === ROLES.STAFF) {
      const membership = await ProjectMember.findOne({
        where: { project_id: project.id, user_id: actor.id_nik },
        transaction: t,
      });
      if (!membership) {
        throw ApiError.forbidden('Anda bukan anggota project ini');
      }
      if (membership.membership_role !== 'CONTRIBUTOR') {
        throw ApiError.forbidden('Role anggota project Anda hanya dapat melihat project ini');
      }
    }

    const assigneeId = actorRole === ROLES.STAFF ? actor.id_nik : payload.assignee_id || actor.id_nik;
    if (assigneeId) {
      const assignee = await User.findByPk(assigneeId, {
        include: [{ model: Role, as: 'role' }],
        transaction: t,
      });
      if (!assignee) {
        throw ApiError.badRequest('Penanggung jawab tidak ditemukan atau nonaktif');
      }
      if (assignee.id_unit !== project.unit_id && getRoleName(assignee) !== ROLES.ADMIN) {
        throw ApiError.badRequest('Penanggung jawab harus berada pada unit kerja yang sama dengan project');
      }
    }

    const task = await Task.create(
      {
        project_id: project.id,
        unit_id: project.unit_id,
        template_id: template.id,
        assignee_id: assigneeId,
        created_by: actor.id_nik,
        title: payload.title || template.name,
        description: template.description,
        target: template.default_target,
        work_mode: WORK_MODE.ROUTINE,
        status: TASK_STATUS.DRAFT,
        progress_percent: 0,
        estimated_minutes: template.default_duration_minutes,
        actual_minutes: 0,
        start_date: payload.start_date || null,
        deadline: payload.deadline || null,
      },
      { transaction: t }
    );

    await ProgressHistory.create(
      {
        task_id: task.id,
        actor_id: actor.id_nik,
        previous_status: null,
        new_status: task.status,
        previous_progress: null,
        new_progress: 0,
        note: `Task dibuat dari template "${template.name}"`,
      },
      { transaction: t }
    );

    await recordActivity({
      userId: actor.id_nik,
      action: 'TASK_CREATED_FROM_TEMPLATE',
      entityType: 'task',
      entityId: task.id,
      metadata: { template_id: template.id, project_id: project.id },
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

    // Poin 7: notifikasi penugasan ke PIC (sama dengan createTask, tanpa notifikasi ke diri sendiri).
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

    return task;
  });
};


const templateBulkCache = new Map();
const TEMPLATE_BULK_TTL_MS = 5 * 60 * 1000;
const getTemplateBulkCache = (key) => {
  if (!key) return null;
  const e = templateBulkCache.get(key);
  if (!e) return null;
  if (e.expiresAt < Date.now()) { templateBulkCache.delete(key); return null; }
  return e.value;
};
const setTemplateBulkCache = (key, value) => {
  if (!key) return;
  templateBulkCache.set(key, { value, expiresAt: Date.now() + TEMPLATE_BULK_TTL_MS });
};

const createTasksFromTemplateBulk = async (templateId, payload, actor, ipAddress = null) => {
  const clientRequestId = payload.client_request_id ? String(payload.client_request_id).trim() : null;
  const cacheKey = clientRequestId ? `${actor.id_nik}:tpl:${templateId}:${clientRequestId}` : null;
  const cached = getTemplateBulkCache(cacheKey);
  if (cached) return { ...cached, idempotent_replay: true };

  const rawIds = Array.isArray(payload.assignee_ids) ? payload.assignee_ids : [];
  let uniqueIds = Array.from(new Set(rawIds.filter(Boolean)));
  const actorRole = getRoleName(actor);
  if (actorRole === ROLES.STAFF) {
    uniqueIds = uniqueIds.length > 0 ? [actor.id_nik] : [];
  }

  if (uniqueIds.length === 0) {
    const task = await createTaskFromTemplate(templateId, { ...payload, assignee_id: payload.assignee_id || null }, actor, ipAddress);
    const result = { mode: 'SINGLE', created_count: 1, failed_count: 0, created: [{ assignee_id: task.assignee_id || null, task }], failed: [] };
    setTemplateBulkCache(cacheKey, result);
    return result;
  }

  const created = [];
  const failed = [];
  for (const assigneeId of uniqueIds) {
    try {
      const task = await createTaskFromTemplate(templateId, { ...payload, assignee_id: assigneeId }, actor, ipAddress);
      created.push({ assignee_id: assigneeId, task });
    } catch (err) {
      failed.push({ assignee_id: assigneeId, message: err?.message || 'Gagal membuat tugas dari template', code: err?.code || 'TASK_CREATE_FAILED' });
    }
  }
  const result = { mode: 'BULK_PER_ASSIGNEE', created_count: created.length, failed_count: failed.length, created, failed };
  setTemplateBulkCache(cacheKey, result);
  return result;
};

module.exports = {
  listTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  createTaskFromTemplate,
  createTasksFromTemplateBulk,
};
