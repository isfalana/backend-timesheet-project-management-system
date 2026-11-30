const { Op } = require('sequelize');
const { sequelize, ActivityTemplate, Unit, User, Project, Task, ProgressHistory } = require('../models');
const { ROLES } = require('../constants/roles');
const { TASK_STATUS, WORK_MODE } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');

const TEMPLATE_INCLUDE = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id', 'name', 'code'],
  },
  {
    model: User,
    as: 'creator',
    attributes: ['id', 'username', 'full_name', 'role'],
  },
];

const listTemplates = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['name', 'frequency', 'created_at', 'default_duration_minutes'],
    'name'
  );

  const includeGlobal = query.include_global !== false;
  const where = {};

  if (actor.role === ROLES.ADMIN) {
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

  if (query.is_active !== undefined && actor.role === ROLES.ADMIN) {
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
  if (actor.role !== ROLES.ADMIN && template.unit_id !== null && template.unit_id !== actor.unit_id) {
    throw ApiError.forbidden('Template aktivitas ini milik unit lain');
  }
  return template;
};

const createTemplate = async (payload, actor, ipAddress = null) => {
  let targetUnitId = payload.unit_id ?? null;

  if (actor.role === ROLES.KEPALA_UNIT) {
    if (!actor.unit_id) {
      throw ApiError.forbidden('Akun Kepala Unit belum terikat unit kerja');
    }
    if (payload.unit_id && payload.unit_id !== actor.unit_id) {
      throw ApiError.forbidden('Kepala Unit hanya dapat membuat template untuk unitnya sendiri');
    }
    targetUnitId = actor.unit_id;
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
    created_by: actor.id,
  });

  await recordActivity({
    userId: actor.id,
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

  if (actor.role === ROLES.KEPALA_UNIT) {
    if (template.unit_id !== actor.unit_id) {
      throw ApiError.forbidden('Anda hanya dapat mengubah template milik unit Anda');
    }
    if (payload.unit_id !== undefined && payload.unit_id !== actor.unit_id) {
      throw ApiError.forbidden('Kepala Unit tidak dapat memindahkan template ke unit lain atau global');
    }
  } else if (payload.unit_id) {
    const unit = await Unit.findByPk(payload.unit_id);
    if (!unit) throw ApiError.notFound('Unit kerja tidak ditemukan');
  }

  await template.update(payload);

  await recordActivity({
    userId: actor.id,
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
  if (actor.role === ROLES.KEPALA_UNIT && template.unit_id !== actor.unit_id) {
    throw ApiError.forbidden('Anda hanya dapat menghapus template milik unit Anda');
  }
  await template.destroy();
  await recordActivity({
    userId: actor.id,
    action: 'TEMPLATE_DELETED',
    entityType: 'activity_template',
    entityId: id,
    ipAddress,
  });
};

const createTaskFromTemplate = async (templateId, payload, actor, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const template = await ActivityTemplate.findByPk(templateId, { transaction: t });
    if (!template || !template.is_active) {
      throw ApiError.notFound('Template aktivitas tidak ditemukan atau nonaktif');
    }
    if (actor.role !== ROLES.ADMIN && template.unit_id !== null && template.unit_id !== actor.unit_id) {
      throw ApiError.forbidden('Anda tidak memiliki akses menggunakan template unit lain');
    }

    const project = await Project.findByPk(payload.project_id, { transaction: t });
    if (!project) {
      throw ApiError.notFound('Project tidak ditemukan');
    }
    if (actor.role !== ROLES.ADMIN && project.unit_id !== actor.unit_id) {
      throw ApiError.forbidden('Anda tidak memiliki akses membuat task di unit lain');
    }
    if (template.unit_id !== null && template.unit_id !== project.unit_id) {
      throw ApiError.badRequest('Template unit tidak cocok dengan unit project tujuan');
    }

    let assigneeId = actor.role === ROLES.STAFF ? actor.id : payload.assignee_id || actor.id;
    if (assigneeId) {
      const assignee = await User.findByPk(assigneeId, { transaction: t });
      if (!assignee || !assignee.is_active) {
        throw ApiError.badRequest('Penanggung jawab tidak ditemukan atau nonaktif');
      }
      if (assignee.unit_id !== project.unit_id && assignee.role !== ROLES.ADMIN) {
        throw ApiError.badRequest('Penanggung jawab harus berada pada unit kerja yang sama dengan project');
      }
    }

    const task = await Task.create(
      {
        project_id: project.id,
        unit_id: project.unit_id,
        template_id: template.id,
        assignee_id: assigneeId,
        created_by: actor.id,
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
        actor_id: actor.id,
        previous_status: null,
        new_status: task.status,
        previous_progress: null,
        new_progress: 0,
        note: `Task dibuat dari template "${template.name}"`,
      },
      { transaction: t }
    );

    await recordActivity({
      userId: actor.id,
      action: 'TASK_CREATED_FROM_TEMPLATE',
      entityType: 'task',
      entityId: task.id,
      metadata: { template_id: template.id, project_id: project.id },
      ipAddress,
      transaction: t,
    });

    return task;
  });
};

module.exports = {
  listTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  createTaskFromTemplate,
};
