const { Op } = require('sequelize');
const { sequelize, Project, Unit, User, Role, Task } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { getTodayJakarta } = require('../utils/date');
const { recordActivity } = require('./audit.service');

const PROJECT_INCLUDE = [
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

const listProjects = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['name', 'status', 'deadline', 'created_at', 'project_type'],
    'created_at'
  );

  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.status) where.status = query.status;
  if (query.project_type) where.project_type = query.project_type;
  if (query.search) {
    where[Op.or] = [
      { name: { [Op.iLike]: `%${query.search}%` } },
      { code: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const { count, rows } = await Project.findAndCountAll({
    where,
    include: PROJECT_INCLUDE,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });

  const projectIds = rows.map((p) => p.id);
  const today = getTodayJakarta();
  const taskStatsRaw = projectIds.length
    ? await Task.findAll({
        attributes: [
          'project_id',
          'status',
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [
            sequelize.fn(
              'SUM',
              sequelize.literal(
                `CASE WHEN deadline IS NOT NULL AND deadline < '${today}' AND status != '${TASK_STATUS.APPROVED}' THEN 1 ELSE 0 END`
              )
            ),
            'overdue_count',
          ],
        ],
        where: { project_id: projectIds },
        group: ['project_id', 'status'],
        raw: true,
      })
    : [];

  const statsMap = {};
  for (const row of taskStatsRaw) {
    if (!statsMap[row.project_id]) {
      statsMap[row.project_id] = {
        total_tasks: 0,
        overdue_tasks: 0,
        by_status: {
          DRAFT: 0,
          IN_PROGRESS: 0,
          SUBMITTED: 0,
          APPROVED: 0,
          REVISION: 0,
        },
      };
    }
    const c = Number(row.count);
    statsMap[row.project_id].total_tasks += c;
    statsMap[row.project_id].overdue_tasks += Number(row.overdue_count || 0);
    statsMap[row.project_id].by_status[row.status] = c;
  }

  const items = rows.map((p) => ({
    ...p.get({ plain: true }),
    stats: statsMap[p.id] || {
      total_tasks: 0,
      overdue_tasks: 0,
      by_status: { DRAFT: 0, IN_PROGRESS: 0, SUBMITTED: 0, APPROVED: 0, REVISION: 0 },
    },
  }));

  return {
    items,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getProjectById = async (id, actor) => {
  const project = await Project.findByPk(id, {
    include: [
      ...PROJECT_INCLUDE,
      {
        model: Task,
        as: 'tasks',
        attributes: [
          'id',
          'title',
          'status',
          'priority',
          'work_mode',
          'progress_percent',
          'estimated_minutes',
          'actual_minutes',
          'deadline',
          'assignee_id',
        ],
        include: [
          {
            model: User,
            as: 'assignee',
            attributes: ['id_nik', 'nama_karyawan'],
          },
        ],
      },
    ],
  });

  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  if (getRoleName(actor) !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda tidak memiliki akses melihat project unit lain');
  }

  return project;
};

const createProject = async (payload, actor, ipAddress = null) => {
  const unitId =
    getRoleName(actor) === ROLES.ADMIN
      ? payload.unit_id || actor.id_unit
      : resolveUnitScope(actor, payload.unit_id);

  if (!unitId) {
    throw ApiError.badRequest('unit_id wajib diisi untuk membuat project');
  }

  const unit = await Unit.findByPk(unitId);
  if (!unit) {
    throw ApiError.badRequest('Unit kerja tidak ditemukan atau nonaktif');
  }

  if (payload.start_date && payload.deadline && payload.deadline < payload.start_date) {
    throw ApiError.badRequest('Deadline project tidak boleh lebih awal dari tanggal mulai');
  }

  const project = await Project.create({
    unit_id: unitId,
    name: payload.name,
    code: payload.code || null,
    description: payload.description || null,
    project_type: payload.project_type,
    target: payload.target || null,
    start_date: payload.start_date || null,
    deadline: payload.deadline || null,
    status: payload.status,
    created_by: actor.id_nik,
  });

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_CREATED',
    entityType: 'project',
    entityId: project.id,
    metadata: { name: project.name, unit_id: project.unit_id, project_type: project.project_type },
    ipAddress,
  });

  return Project.findByPk(project.id, { include: PROJECT_INCLUDE });
};

const updateProject = async (id, payload, actor, ipAddress = null) => {
  const project = await Project.findByPk(id);
  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  if (getRoleName(actor) !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda hanya dapat mengubah project di unit Anda');
  }

  const nextStart = payload.start_date !== undefined ? payload.start_date : project.start_date;
  const nextDeadline = payload.deadline !== undefined ? payload.deadline : project.deadline;
  if (nextStart && nextDeadline && nextDeadline < nextStart) {
    throw ApiError.badRequest('Deadline project tidak boleh lebih awal dari tanggal mulai');
  }

  await project.update(payload);

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_UPDATED',
    entityType: 'project',
    entityId: project.id,
    metadata: payload,
    ipAddress,
  });

  return Project.findByPk(project.id, { include: PROJECT_INCLUDE });
};

const deleteProject = async (id, actor, ipAddress = null) => {
  const project = await Project.findByPk(id);
  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  if (getRoleName(actor) !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda hanya dapat menghapus project di unit Anda');
  }

  await project.destroy();

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_DELETED',
    entityType: 'project',
    entityId: id,
    ipAddress,
  });
};

module.exports = {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
};
