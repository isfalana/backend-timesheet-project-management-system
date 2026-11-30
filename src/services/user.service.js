const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize, User, Unit, RefreshToken, ActivityLog } = require('../models');
const { ROLES } = require('../constants/roles');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');

const USER_INCLUDE = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id', 'name', 'code', 'is_active'],
  },
];

const listUsers = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['full_name', 'username', 'role', 'created_at', 'last_login_at'],
    'full_name'
  );

  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.role) where.role = query.role;
  if (query.is_active !== undefined) where.is_active = query.is_active;
  if (actor.role !== ROLES.ADMIN) {
    where.is_active = true;
  }
  if (query.search) {
    where[Op.or] = [
      { full_name: { [Op.iLike]: `%${query.search}%` } },
      { username: { [Op.iLike]: `%${query.search}%` } },
      { email: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const { count, rows } = await User.findAndCountAll({
    where,
    include: USER_INCLUDE,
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

const getUserById = async (id, actor) => {
  const user = await User.findByPk(id, { include: USER_INCLUDE });
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  if (actor.role === ROLES.KEPALA_UNIT && user.unit_id !== actor.unit_id) {
    throw ApiError.forbidden('Anda hanya dapat melihat anggota di unit Anda');
  }
  if (actor.role === ROLES.STAFF && user.id !== actor.id) {
    throw ApiError.forbidden('Anda tidak memiliki akses melihat detail pengguna lain');
  }

  return user;
};

const createUser = async (payload, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    if (payload.unit_id) {
      const unit = await Unit.findByPk(payload.unit_id, { transaction: t });
      if (!unit) {
        throw ApiError.notFound('Unit kerja tidak ditemukan');
      }
    } else if (payload.role !== ROLES.ADMIN) {
      throw ApiError.badRequest('User dengan role Kepala Unit atau Staff harus memiliki unit_id');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);

    const user = await User.create(
      {
        unit_id: payload.unit_id || null,
        username: payload.username,
        email: payload.email.toLowerCase(),
        full_name: payload.full_name,
        password_hash: passwordHash,
        role: payload.role,
        position: payload.position || null,
        phone: payload.phone || null,
        is_active: payload.is_active !== undefined ? payload.is_active : true,
      },
      { transaction: t }
    );

    if (payload.set_as_unit_head && payload.unit_id) {
      if (payload.role !== ROLES.KEPALA_UNIT) {
        throw ApiError.badRequest('Hanya user dengan role KEPALA_UNIT yang dapat dijadikan kepala unit');
      }
      await Unit.update(
        { head_user_id: user.id },
        { where: { id: payload.unit_id }, transaction: t }
      );
    }

    await recordActivity({
      userId: actorId,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: user.id,
      metadata: { username: user.username, role: user.role, unit_id: user.unit_id },
      ipAddress,
      transaction: t,
    });

    return User.findByPk(user.id, { include: USER_INCLUDE, transaction: t });
  });
};

const updateUser = async (id, payload, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const user = await User.findByPk(id, { transaction: t });
    if (!user) {
      throw ApiError.notFound('Pengguna tidak ditemukan');
    }

    if (payload.unit_id) {
      const unit = await Unit.findByPk(payload.unit_id, { transaction: t });
      if (!unit) throw ApiError.notFound('Unit kerja tidak ditemukan');
    }

    const nextRole = payload.role || user.role;
    const nextUnitId = payload.unit_id !== undefined ? payload.unit_id : user.unit_id;
    if (nextRole !== ROLES.ADMIN && !nextUnitId) {
      throw ApiError.badRequest('User dengan role Kepala Unit atau Staff harus memiliki unit_id');
    }

    const updates = { ...payload };
    delete updates.set_as_unit_head;
    if (updates.email) updates.email = updates.email.toLowerCase();

    await user.update(updates, { transaction: t });

    if (payload.set_as_unit_head && nextUnitId) {
      if (nextRole !== ROLES.KEPALA_UNIT) {
        throw ApiError.badRequest('Hanya user dengan role KEPALA_UNIT yang dapat dijadikan kepala unit');
      }
      await Unit.update(
        { head_user_id: user.id },
        { where: { id: nextUnitId }, transaction: t }
      );
    }

    if (payload.is_active === false) {
      await RefreshToken.update(
        { revoked_at: new Date() },
        { where: { user_id: user.id, revoked_at: null }, transaction: t }
      );
    }

    await recordActivity({
      userId: actorId,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: user.id,
      metadata: updates,
      ipAddress,
      transaction: t,
    });

    return User.findByPk(user.id, { include: USER_INCLUDE, transaction: t });
  });
};

const resetPassword = async (id, { new_password, must_change_password = true }, actorId, ipAddress = null) => {
  return sequelize.transaction(async (t) => {
    const user = await User.findByPk(id, { transaction: t });
    if (!user) {
      throw ApiError.notFound('Pengguna tidak ditemukan');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    await user.update(
      {
        password_hash: passwordHash,
        must_change_password,
      },
      { transaction: t }
    );

    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { user_id: id, revoked_at: null }, transaction: t }
    );

    await recordActivity({
      userId: actorId,
      action: 'USER_PASSWORD_RESET',
      entityType: 'user',
      entityId: id,
      ipAddress,
      transaction: t,
    });

    return { id: user.id, username: user.username, must_change_password };
  });
};

const getUserActivity = async (targetUserId, query, actor) => {
  const targetUser = await getUserById(targetUserId, actor);
  const { page, limit, offset } = getPaginationParams(query, ['created_at'], 'created_at');

  const { count, rows } = await ActivityLog.findAndCountAll({
    where: { user_id: targetUser.id },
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
