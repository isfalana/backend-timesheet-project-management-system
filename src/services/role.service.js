const { Op } = require('sequelize');
const { Role, User } = require('../models');
const ApiError = require('../utils/ApiError');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { recordActivity } = require('./audit.service');

const listRoles = async (query) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['id_role', 'nama_role', 'created_at'],
    'id_role'
  );

  const where = {};
  if (query.search) {
    where[Op.or] = [
      { id_role: { [Op.iLike]: `%${query.search}%` } },
      { nama_role: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const { count, rows } = await Role.findAndCountAll({
    where,
    paranoid: query.include_deleted !== true,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
  });

  return {
    items: rows,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getRoleById = async (idRole) => {
  const role = await Role.findByPk(idRole, { paranoid: false });
  if (!role) {
    throw ApiError.notFound('Role tidak ditemukan');
  }
  return role;
};

const createRole = async (payload, actorId, ipAddress = null) => {
  const existing = await Role.findOne({ where: { nama_role: payload.nama_role } });
  if (existing) {
    throw ApiError.conflict(`Role "${payload.nama_role}" sudah terdaftar`);
  }

  const role = await Role.create({
    nama_role: payload.nama_role,
    izin_akses: payload.izin_akses || [],
  });

  await recordActivity({
    userId: actorId,
    action: 'ROLE_CREATED',
    entityType: 'role',
    entityId: role.id_role,
    metadata: { nama_role: role.nama_role, izin_akses: role.izin_akses },
    ipAddress,
  });

  return role;
};

const updateRole = async (idRole, payload, actorId, ipAddress = null) => {
  const role = await Role.findByPk(idRole, { paranoid: false });
  if (!role) {
    throw ApiError.notFound('Role tidak ditemukan');
  }

  if (payload.is_active === false && !role.deleted_at) {
    const activeUsersCount = await User.count({ where: { id_role: idRole } });
    if (activeUsersCount > 0) {
      throw ApiError.conflict(
        `Role tidak dapat dinonaktifkan karena masih digunakan oleh ${activeUsersCount} karyawan aktif`
      );
    }
    await role.destroy();
  } else if (payload.is_active === true && role.deleted_at) {
    await role.restore();
  }

  const updates = {};
  if (payload.nama_role !== undefined) updates.nama_role = payload.nama_role;
  if (payload.izin_akses !== undefined) updates.izin_akses = payload.izin_akses;

  if (Object.keys(updates).length > 0) {
    await role.update(updates);
  }

  await recordActivity({
    userId: actorId,
    action: 'ROLE_UPDATED',
    entityType: 'role',
    entityId: role.id_role,
    metadata: payload,
    ipAddress,
  });

  return Role.findByPk(idRole, { paranoid: false });
};

const deleteRole = async (idRole, actorId, ipAddress = null) => {
  const role = await Role.findByPk(idRole);
  if (!role) {
    throw ApiError.notFound('Role tidak ditemukan');
  }
  const activeUsersCount = await User.count({ where: { id_role: idRole } });
  if (activeUsersCount > 0) {
    throw ApiError.conflict(
      `Role tidak dapat dihapus karena masih digunakan oleh ${activeUsersCount} karyawan aktif`
    );
  }
  await role.destroy();
  await recordActivity({
    userId: actorId,
    action: 'ROLE_DELETED',
    entityType: 'role',
    entityId: idRole,
    ipAddress,
  });
};

module.exports = {
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
