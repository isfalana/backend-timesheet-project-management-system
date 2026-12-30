const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize, User, Unit, Role, RefreshToken, ActivityLog } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');

const USER_INCLUDE = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id_unit', 'nama_unit', 'nik_karyawan', 'deleted_at'],
  },
  {
    model: Role,
    as: 'role',
    attributes: ['id_role', 'nama_role', 'izin_akses'],
  },
];

const listUsers = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['id_nik', 'nama_karyawan', 'id_role', 'created_at', 'last_login'],
    'nama_karyawan'
  );

  const actorRole = getRoleName(actor);
  const requestedUnitId = query.id_unit || query.unit_id || null;
  const scopedUnitId = resolveUnitScope(actor, requestedUnitId);
  const showDeleted =
    actorRole === ROLES.ADMIN &&
    (query.include_deleted === true || query.include_deleted === 'true' || query.is_active === false || query.is_active === 'false');

  const where = {};
  if (scopedUnitId) where.id_unit = scopedUnitId;
  if (query.id_role) where.id_role = query.id_role;
  if (actorRole === ROLES.ADMIN && query.is_active === false) {
    where.deleted_at = { [Op.ne]: null };
  }
  if (query.search) {
    where[Op.or] = [
      { id_nik: { [Op.iLike]: `%${query.search}%` } },
      { nama_karyawan: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const include = [
    USER_INCLUDE[0],
    query.role
      ? {
          model: Role,
          as: 'role',
          attributes: ['id_role', 'nama_role', 'izin_akses'],
          where: { nama_role: query.role.toUpperCase() },
          required: true,
        }
      : USER_INCLUDE[1],
  ];

  const { count, rows } = await User.findAndCountAll({
    where,
    paranoid: !showDeleted,
    include,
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

const getUserById = async (idNik, actor) => {
  const actorRole = getRoleName(actor);
  const user = await User.findByPk(idNik, {
    paranoid: actorRole !== ROLES.ADMIN,
    include: USER_INCLUDE,
  });
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  if (actorRole === ROLES.ADMIN) {
    return user;
  }
  if (actorRole === ROLES.KEPALA_UNIT) {
    if (user.id_unit !== actor.id_unit) {
      throw ApiError.forbidden('Anda hanya dapat melihat anggota di unit Anda');
    }
    return user;
  }
  if (actorRole === ROLES.STAFF) {
    if (user.id_nik !== actor.id_nik) {
      throw ApiError.forbidden('Anda tidak memiliki akses melihat detail pengguna lain');
    }
    return user;
  }

  throw ApiError.forbidden('Role Anda tidak memiliki akses untuk melihat detail pengguna ini');
};

const createUser = async (payload, actorId, ipAddress = null) => {
  await sequelize.transaction(async (t) => {
    const existingNik = await User.findByPk(payload.id_nik, { paranoid: false, transaction: t });
    if (existingNik) {
      if (existingNik.deleted_at) {
        throw ApiError.conflict(
          `NIK "${payload.id_nik}" sudah terdaftar sebagai akun nonaktif. Aktifkan kembali akun tersebut lewat menu Pengguna (centang "Tampilkan akun nonaktif", lalu Ubah > Aktifkan).`
        );
      }
      throw ApiError.conflict(`NIK "${payload.id_nik}" sudah terdaftar dan masih aktif.`);
    }

    const role = await Role.findByPk(payload.id_role, { transaction: t });
    if (!role) {
      throw ApiError.notFound('Role tidak ditemukan atau nonaktif');
    }

    const unit = await Unit.findByPk(payload.id_unit, { transaction: t });
    if (!unit) {
      throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);

    const user = await User.create(
      {
        id_nik: payload.id_nik,
        id_unit: payload.id_unit,
        id_role: role.id_role,
        nama_karyawan: payload.nama_karyawan,
        password: passwordHash,
      },
      { transaction: t }
    );

    if (payload.set_as_unit_head && payload.id_unit) {
      if (role.nama_role !== ROLES.KEPALA_UNIT) {
        throw ApiError.badRequest('Hanya user dengan role KEPALA_UNIT yang dapat dijadikan kepala unit');
      }
      const existingHead = await Unit.findOne({
        where: { nik_karyawan: user.id_nik, id_unit: { [Op.ne]: payload.id_unit } },
        attributes: ['id_unit', 'nama_unit'],
        transaction: t,
      });
      if (existingHead) {
        throw ApiError.badRequest(
          `Pengguna ini sudah ditetapkan sebagai Kepala Unit di "${existingHead.nama_unit}"`
        );
      }
      const targetUnit = await Unit.findByPk(payload.id_unit, {
        attributes: ['id_unit', 'nama_unit', 'nik_karyawan'],
        transaction: t,
      });
      if (targetUnit?.nik_karyawan && targetUnit.nik_karyawan !== user.id_nik) {
        throw ApiError.badRequest(
          `Unit "${targetUnit.nama_unit}" sudah memiliki Kepala Unit. Ubah Kepala Unit dari halaman Master Data > Unit.`
        );
      }
      await Unit.update(
        { nik_karyawan: user.id_nik },
        { where: { id_unit: payload.id_unit }, transaction: t }
      );
    }

    await recordActivity({
      userId: actorId,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: user.id_nik,
      metadata: { id_nik: user.id_nik, id_role: user.id_role, id_unit: user.id_unit },
      ipAddress,
      transaction: t,
    });
  });

  return User.findByPk(payload.id_nik, { include: USER_INCLUDE });
};

const updateUser = async (idNik, payload, actorId, ipAddress = null) => {
  await sequelize.transaction(async (t) => {
    const user = await User.findByPk(idNik, {
      paranoid: false,
      include: [{ model: Role, as: 'role' }],
      transaction: t,
    });
    if (!user) {
      throw ApiError.notFound('Pengguna tidak ditemukan');
    }

    let nextRole = user.role;
    if (payload.id_role !== undefined) {
      nextRole = await Role.findByPk(payload.id_role, { transaction: t });
      if (!nextRole) throw ApiError.notFound('Role tidak ditemukan atau nonaktif');
    }

    if (payload.id_unit) {
      const unit = await Unit.findByPk(payload.id_unit, { transaction: t });
      if (!unit) throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    const nextUnitId = payload.id_unit !== undefined ? payload.id_unit : user.id_unit;
    if (!nextUnitId) {
      throw ApiError.badRequest('Setiap pengguna harus memiliki id_unit');
    }

    const headedUnit = await Unit.findOne({
      where: { nik_karyawan: user.id_nik },
      attributes: ['id_unit', 'nama_unit'],
      transaction: t,
    });

    if (payload.is_active === false && !user.deleted_at) {
      if (headedUnit) {
        throw ApiError.badRequest(
          `Pengguna ini masih menjabat sebagai Kepala Unit "${headedUnit.nama_unit}". Pindahkan/lepaskan jabatan Kepala Unit terlebih dahulu sebelum menonaktifkan akun.`
        );
      }
      await user.destroy({ transaction: t });
      await RefreshToken.update(
        { revoked_at: new Date() },
        { where: { id_nik: user.id_nik, revoked_at: null }, transaction: t }
      );
    } else if (payload.is_active === true && user.deleted_at) {
      await user.restore({ transaction: t });
    }

    if (headedUnit && payload.id_role !== undefined && nextRole?.nama_role !== ROLES.KEPALA_UNIT) {
      throw ApiError.badRequest(
        `Pengguna ini masih menjabat sebagai Kepala Unit "${headedUnit.nama_unit}". Role Kepala Unit tidak dapat diubah sebelum jabatan kepala unit dilepas.`
      );
    }

    if (headedUnit && payload.id_unit !== undefined && payload.id_unit !== headedUnit.id_unit) {
      throw ApiError.badRequest(
        `Pengguna ini masih menjabat sebagai Kepala Unit "${headedUnit.nama_unit}". Pindahkan/lepaskan jabatan Kepala Unit terlebih dahulu sebelum memindahkan unit.`
      );
    }

    const updates = {};
    if (payload.id_unit !== undefined) updates.id_unit = payload.id_unit;
    if (payload.id_role !== undefined) updates.id_role = payload.id_role;
    if (payload.nama_karyawan !== undefined) updates.nama_karyawan = payload.nama_karyawan;

    if (Object.keys(updates).length > 0) {
      await user.update(updates, { transaction: t });
    }

    if (payload.set_as_unit_head && nextUnitId) {
      if (nextRole?.nama_role !== ROLES.KEPALA_UNIT) {
        throw ApiError.badRequest('Hanya user dengan role KEPALA_UNIT yang dapat dijadikan kepala unit');
      }
      const existingHead = await Unit.findOne({
        where: { nik_karyawan: user.id_nik, id_unit: { [Op.ne]: nextUnitId } },
        attributes: ['id_unit', 'nama_unit'],
        transaction: t,
      });
      if (existingHead) {
        throw ApiError.badRequest(
          `Pengguna ini sudah ditetapkan sebagai Kepala Unit di "${existingHead.nama_unit}"`
        );
      }
      const targetUnit = await Unit.findByPk(nextUnitId, {
        attributes: ['id_unit', 'nama_unit', 'nik_karyawan'],
        transaction: t,
      });
      if (targetUnit?.nik_karyawan && targetUnit.nik_karyawan !== user.id_nik) {
        throw ApiError.badRequest(
          `Unit "${targetUnit.nama_unit}" sudah memiliki Kepala Unit. Ubah Kepala Unit dari halaman Master Data > Unit.`
        );
      }
      await Unit.update(
        { nik_karyawan: user.id_nik },
        { where: { id_unit: nextUnitId }, transaction: t }
      );
    }

    await recordActivity({
      userId: actorId,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: user.id_nik,
      metadata: payload,
      ipAddress,
      transaction: t,
    });
  });

  return User.findByPk(idNik, { paranoid: false, include: USER_INCLUDE });
};

const resetPassword = async (idNik, { new_password }, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const user = await User.findByPk(idNik, { transaction: t });
    if (!user) {
      throw ApiError.notFound('Pengguna tidak ditemukan');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    await user.update({ password: passwordHash }, { transaction: t });

    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { id_nik: idNik, revoked_at: null }, transaction: t }
    );

    await recordActivity({
      userId: actorId,
      action: 'USER_PASSWORD_RESET',
      entityType: 'user',
      entityId: idNik,
      ipAddress,
      transaction: t,
    });

    return { id_nik: user.id_nik, nama_karyawan: user.nama_karyawan };
  });
};

const getUserActivity = async (targetNik, query, actor) => {
  const targetUser = await getUserById(targetNik, actor);
  const { page, limit, offset } = getPaginationParams(query, ['created_at'], 'created_at');

  const { count, rows } = await ActivityLog.findAndCountAll({
    where: { user_id: targetUser.id_nik },
    limit,
    offset,
    order: [['created_at', 'DESC']],
  });

  return {
    items: rows,
    meta: buildPaginationMeta(count, page, limit),
  };
};

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  resetPassword,
  getUserActivity,
};
