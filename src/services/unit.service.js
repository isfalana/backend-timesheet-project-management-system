const { Op } = require('sequelize');
const { sequelize, Workspace, Unit, User, Project, Task } = require('../models');
const { ROLES } = require('../constants/roles');
const ApiError = require('../utils/ApiError');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');

const UNIT_INCLUDE = [
  {
    model: Workspace,
    as: 'workspace',
    attributes: ['id', 'name', 'code'],
  },
  {
    model: User,
    as: 'headUser',
    attributes: ['id', 'username', 'full_name', 'email', 'role'],
  },
];

const listUnits = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['name', 'code', 'created_at', 'is_active'],
    'name'
  );

  const where = {};
  if (query.workspace_id) where.workspace_id = query.workspace_id;
  if (query.is_active !== undefined) where.is_active = query.is_active;
  if (actor.role !== ROLES.ADMIN) {
    where.is_active = true;
  }
  if (query.search) {
    where[Op.or] = [
      { name: { [Op.iLike]: `%${query.search}%` } },
      { code: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const { count, rows } = await Unit.findAndCountAll({
    where,
    include: UNIT_INCLUDE,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });

  // Enrich with counts efficiently
  const unitIds = rows.map((u) => u.id);
  const [memberCounts, projectCounts, taskCounts] = await Promise.all([
    unitIds.length
      ? User.findAll({
          attributes: ['unit_id', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
          where: { unit_id: unitIds, is_active: true },
          group: ['unit_id'],
          raw: true,
        })
      : [],
    unitIds.length
      ? Project.findAll({
          attributes: ['unit_id', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
          where: { unit_id: unitIds },
          group: ['unit_id'],
          raw: true,
        })
      : [],
    unitIds.length
      ? Task.findAll({
          attributes: ['unit_id', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
          where: { unit_id: unitIds },
          group: ['unit_id'],
          raw: true,
        })
      : [],
  ]);

  const toMap = (arr) =>
    arr.reduce((acc, item) => {
      acc[item.unit_id] = Number(item.count);
      return acc;
    }, {});

  const memberMap = toMap(memberCounts);
  const projectMap = toMap(projectCounts);
  const taskMap = toMap(taskCounts);

  const items = rows.map((unit) => ({
    ...unit.get({ plain: true }),
    stats: {
      active_members: memberMap[unit.id] || 0,
      projects: projectMap[unit.id] || 0,
      tasks: taskMap[unit.id] || 0,
    },
  }));

  return {
    items,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getUnitById = async (id, actor) => {
  if (actor.role !== ROLES.ADMIN && actor.unit_id !== id) {
    throw ApiError.forbidden('Anda hanya dapat melihat detail unit kerja Anda sendiri');
  }

  const unit = await Unit.findByPk(id, {
    include: [
      ...UNIT_INCLUDE,
      {
        model: User,
        as: 'members',
        attributes: ['id', 'username', 'full_name', 'email', 'role', 'position', 'is_active'],
      },
      {
        model: Project,
        as: 'projects',
        attributes: ['id', 'name', 'code', 'project_type', 'status', 'deadline'],
      },
    ],
  });

  if (!unit) {
    throw ApiError.notFound('Unit kerja tidak ditemukan');
  }

  return unit;
};

const createUnit = async (payload, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    let workspaceId = payload.workspace_id;
    if (!workspaceId) {
      const defaultWorkspace = await Workspace.findOne({
        where: { is_active: true },
        order: [['created_at', 'ASC']],
        transaction: t,
      });
      if (!defaultWorkspace) {
        throw ApiError.badRequest('Belum ada workspace aktif. Buat workspace terlebih dahulu.');
      }
      workspaceId = defaultWorkspace.id;
    } else {
      const ws = await Workspace.findByPk(workspaceId, { transaction: t });
      if (!ws) throw ApiError.notFound('Workspace tidak ditemukan');
    }

    let headUser = null;
    if (payload.head_user_id) {
      headUser = await User.findByPk(payload.head_user_id, { transaction: t });
      if (!headUser) throw ApiError.notFound('Calon Kepala Unit tidak ditemukan');
      if (headUser.role === ROLES.ADMIN) {
        throw ApiError.badRequest('User dengan role ADMIN tidak dapat dijadikan Kepala Unit');
      }
    }

    const unit = await Unit.create(
      {
        workspace_id: workspaceId,
        name: payload.name,
        code: payload.code,
        description: payload.description || null,
        head_user_id: payload.head_user_id || null,
        is_active: payload.is_active !== undefined ? payload.is_active : true,
      },
      { transaction: t }
    );

    if (headUser) {
      await headUser.update(
        {
          unit_id: unit.id,
          role: ROLES.KEPALA_UNIT,
        },
        { transaction: t }
      );
    }

    await recordActivity({
      userId: actorId,
      action: 'UNIT_CREATED',
      entityType: 'unit',
      entityId: unit.id,
      metadata: { name: unit.name, code: unit.code },
      ipAddress,
      transaction: t,
    });

    return Unit.findByPk(unit.id, { include: UNIT_INCLUDE, transaction: t });
  });
};

const updateUnit = async (id, payload, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const unit = await Unit.findByPk(id, { transaction: t });
    if (!unit) {
      throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    if (payload.head_user_id !== undefined && payload.head_user_id !== null) {
      const headUser = await User.findByPk(payload.head_user_id, { transaction: t });
      if (!headUser) throw ApiError.notFound('Calon Kepala Unit tidak ditemukan');
      if (headUser.role === ROLES.ADMIN) {
        throw ApiError.badRequest('User dengan role ADMIN tidak dapat dijadikan Kepala Unit');
      }
      await headUser.update({ unit_id: unit.id, role: ROLES.KEPALA_UNIT }, { transaction: t });
    }

    await unit.update(payload, { transaction: t });

    await recordActivity({
      userId: actorId,
      action: 'UNIT_UPDATED',
      entityType: 'unit',
      entityId: unit.id,
      metadata: payload,
      ipAddress,
      transaction: t,
    });

    return Unit.findByPk(unit.id, { include: UNIT_INCLUDE, transaction: t });
  });
};

const assignUnitHead = async (unitId, headUserId, actorId, ipAddress = null) => {
  return updateUnit(unitId, { head_user_id: headUserId }, actorId, ipAddress);
};

const assignMembers = async (unitId, userIds, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const unit = await Unit.findByPk(unitId, { transaction: t });
    if (!unit) {
      throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    const users = await User.findAll({
      where: { id: userIds },
      transaction: t,
    });

    if (users.length !== userIds.length) {
      throw ApiError.badRequest('Sebagian user_id tidak ditemukan');
    }

    await User.update(
      { unit_id: unitId },
      { where: { id: userIds }, transaction: t }
    );

    await recordActivity({
      userId: actorId,
      action: 'UNIT_MEMBERS_ASSIGNED',
      entityType: 'unit',
      entityId: unitId,
      metadata: { user_ids: userIds },
      ipAddress,
      transaction: t,
    });

    return Unit.findByPk(unitId, {
      include: [
        ...UNIT_INCLUDE,
        {
          model: User,
          as: 'members',
          attributes: ['id', 'username', 'full_name', 'email', 'role', 'position', 'is_active'],
        },
      ],
      transaction: t,
    });
  });
};

module.exports = {
  listUnits,
  getUnitById,
  createUnit,
  updateUnit,
  assignUnitHead,
  assignMembers,
};
