const { Op } = require('sequelize');
const { sequelize, Workspace, Unit, User, Role, Project, Task } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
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
    attributes: ['id_nik', 'nama_karyawan', 'id_role'],
    include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
  },
];

const listUnits = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['id_unit', 'nama_unit', 'created_at'],
    'nama_unit'
  );

  const actorRole = getRoleName(actor);
  const showDeleted =
    actorRole === ROLES.ADMIN &&
    (query.include_deleted === true || query.include_deleted === 'true' || query.is_active === false || query.is_active === 'false');

  const where = {};
  if (query.workspace_id) where.workspace_id = query.workspace_id;
  if (actorRole === ROLES.ADMIN && query.is_active === false) {
    where.deleted_at = { [Op.ne]: null };
  }
  if (query.search) {
    where[Op.or] = [
      { id_unit: { [Op.iLike]: `%${query.search}%` } },
      { nama_unit: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const { count, rows } = await Unit.findAndCountAll({
    where,
    paranoid: !showDeleted,
    include: UNIT_INCLUDE,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });

  const unitIds = rows.map((u) => u.id_unit);
  const [memberCounts, projectCounts, taskCounts] = await Promise.all([
    unitIds.length
      ? User.findAll({
          attributes: ['id_unit', [sequelize.fn('COUNT', sequelize.col('id_nik')), 'count']],
          where: { id_unit: unitIds },
          group: ['id_unit'],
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

  const toMap = (arr, keyCol) =>
    arr.reduce((acc, item) => {
      acc[item[keyCol]] = Number(item.count);
      return acc;
    }, {});

  const memberMap = toMap(memberCounts, 'id_unit');
  const projectMap = toMap(projectCounts, 'unit_id');
  const taskMap = toMap(taskCounts, 'unit_id');

  const items = rows.map((unit) => ({
    ...unit.get({ plain: true }),
    stats: {
      active_members: memberMap[unit.id_unit] || 0,
      projects: projectMap[unit.id_unit] || 0,
      tasks: taskMap[unit.id_unit] || 0,
    },
  }));

  return {
    items,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getUnitById = async (idUnit, actor) => {
  if (getRoleName(actor) !== ROLES.ADMIN && actor.id_unit !== idUnit) {
    throw ApiError.forbidden('Anda hanya dapat melihat detail unit kerja Anda sendiri');
  }

  const unit = await Unit.findByPk(idUnit, {
    paranoid: getRoleName(actor) !== ROLES.ADMIN,
    include: [
      ...UNIT_INCLUDE,
      {
        model: User,
        as: 'members',
        attributes: ['id_nik', 'nama_karyawan', 'id_role', 'last_login', 'deleted_at'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role', 'izin_akses'] }],
      },
      {
        model: Project,
        as: 'projects',
        attributes: [
          'id',
          'name',
          'code',
          'project_type',
          'status',
          'start_date',
          'end_date',
          'target_completion_percent',
          'current_progress_percent',
        ],
      },
    ],
  });

  if (!unit) {
    throw ApiError.notFound('Unit kerja tidak ditemukan');
  }

  return unit;
};

const promoteUserAsHead = async (nikKaryawan, idUnit, transaction) => {
  const headUser = await User.findByPk(nikKaryawan, {
    include: [{ model: Role, as: 'role' }],
    transaction,
    paranoid: false,
  });
  if (!headUser) {
    throw ApiError.notFound('Calon Kepala Unit tidak ditemukan');
  }
  if (headUser.deleted_at) {
    throw ApiError.badRequest('Pengguna nonaktif tidak dapat ditetapkan sebagai Kepala Unit');
  }
  if (getRoleName(headUser) === ROLES.ADMIN) {
    throw ApiError.badRequest('User dengan role ADMIN tidak dapat dijadikan Kepala Unit');
  }

  const existingHead = await Unit.findOne({
    where: { nik_karyawan: nikKaryawan, id_unit: { [Op.ne]: idUnit } },
    attributes: ['id_unit', 'nama_unit'],
    transaction,
  });
  if (existingHead) {
    throw ApiError.badRequest(
      `Pengguna ini sudah ditetapkan sebagai Kepala Unit di "${existingHead.nama_unit}"`
    );
  }

  const kepalaUnitRole = await Role.findOne({
    where: { nama_role: ROLES.KEPALA_UNIT },
    transaction,
  });
  if (!kepalaUnitRole) {
    throw ApiError.badRequest('Role KEPALA_UNIT belum tersedia di tabel roles');
  }

  await headUser.update(
    {
      id_unit: idUnit,
      id_role: kepalaUnitRole.id_role,
    },
    { transaction }
  );
};

const normalizeCodePrefix = (value) => {
  if (value === undefined || value === null) return value;
  const normalized = String(value).trim().toUpperCase();
  return normalized || null;
};

const isUnitCodePrefixUniqueError = (err) => {
  if (!err || err.name !== 'SequelizeUniqueConstraintError') return false;
  const fields = err.fields || {};
  if (fields.code_prefix) return true;
  return Array.isArray(err.errors) && err.errors.some((e) => e.path === 'code_prefix');
};

const createUnit = async (payload, actorId, ipAddress = null) => {
  const codePrefix = normalizeCodePrefix(payload.code_prefix);
  if (!codePrefix) {
    throw ApiError.badRequest('Prefix kode unit wajib diisi');
  }

  const createdIdUnit = await sequelize.transaction(async (t) => {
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

    let unit;
    try {
      unit = await Unit.create(
        {
          workspace_id: workspaceId,
          nama_unit: payload.nama_unit,
          code_prefix: codePrefix,
          nik_karyawan: null,
        },
        { transaction: t }
      );
    } catch (err) {
      if (isUnitCodePrefixUniqueError(err)) {
        throw ApiError.conflict('Prefix kode unit sudah digunakan oleh unit lain', null, 'UNIT_CODE_PREFIX_CONFLICT');
      }
      throw err;
    }

    if (payload.nik_karyawan) {
      await promoteUserAsHead(payload.nik_karyawan, unit.id_unit, t);
      await unit.update({ nik_karyawan: payload.nik_karyawan }, { transaction: t });
    }

    await recordActivity({
      userId: actorId,
      action: 'UNIT_CREATED',
      entityType: 'unit',
      entityId: unit.id_unit,
      metadata: { nama_unit: unit.nama_unit, code_prefix: unit.code_prefix, nik_karyawan: payload.nik_karyawan || null },
      ipAddress,
      transaction: t,
    });

    return unit.id_unit;
  });

  return Unit.findByPk(createdIdUnit, { include: UNIT_INCLUDE });
};

const updateUnit = async (idUnit, payload, actorId, ipAddress = null) => {
  await sequelize.transaction(async (t) => {
    const unit = await Unit.findByPk(idUnit, { paranoid: false, transaction: t });
    if (!unit) {
      throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    if (payload.is_active === false && !unit.deleted_at) {
      await unit.destroy({ transaction: t });
    } else if (payload.is_active === true && unit.deleted_at) {
      await unit.restore({ transaction: t });
    }

    if (payload.nik_karyawan !== undefined && payload.nik_karyawan !== null) {
      await promoteUserAsHead(payload.nik_karyawan, unit.id_unit, t);
    }

    const updates = {};
    if (payload.nama_unit !== undefined) updates.nama_unit = payload.nama_unit;
    if (payload.code_prefix !== undefined) {
      const codePrefix = normalizeCodePrefix(payload.code_prefix);
      if (!codePrefix) {
        throw ApiError.badRequest('Prefix kode unit tidak boleh kosong');
      }
      updates.code_prefix = codePrefix;
    }
    if (payload.nik_karyawan !== undefined) updates.nik_karyawan = payload.nik_karyawan;

    if (Object.keys(updates).length > 0) {
      try {
        await unit.update(updates, { transaction: t });
      } catch (err) {
        if (isUnitCodePrefixUniqueError(err)) {
          throw ApiError.conflict('Prefix kode unit sudah digunakan oleh unit lain', null, 'UNIT_CODE_PREFIX_CONFLICT');
        }
        throw err;
      }
    }

    await recordActivity({
      userId: actorId,
      action: 'UNIT_UPDATED',
      entityType: 'unit',
      entityId: unit.id_unit,
      metadata: payload,
      ipAddress,
      transaction: t,
    });
  });

  return Unit.findByPk(idUnit, { paranoid: false, include: UNIT_INCLUDE });
};

const assignUnitHead = async (idUnit, nikKaryawan, actorId, ipAddress = null) => {
  return updateUnit(idUnit, { nik_karyawan: nikKaryawan }, actorId, ipAddress);
};

const assignMembers = async (idUnit, userIds, actorId, ipAddress = null) => {
  await sequelize.transaction(async (t) => {
    const unit = await Unit.findByPk(idUnit, { transaction: t });
    if (!unit) {
      throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    const users = await User.findAll({
      where: { id_nik: userIds },
      transaction: t,
    });

    if (users.length !== userIds.length) {
      throw ApiError.badRequest('Sebagian id_nik tidak ditemukan');
    }

    await User.update(
      { id_unit: idUnit },
      { where: { id_nik: userIds }, transaction: t }
    );

    await recordActivity({
      userId: actorId,
      action: 'UNIT_MEMBERS_ASSIGNED',
      entityType: 'unit',
      entityId: idUnit,
      metadata: { user_ids: userIds },
      ipAddress,
      transaction: t,
    });
  });

  return Unit.findByPk(idUnit, {
    include: [
      ...UNIT_INCLUDE,
      {
        model: User,
        as: 'members',
        attributes: ['id_nik', 'nama_karyawan', 'id_role', 'deleted_at'],
        include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
      },
    ],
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
