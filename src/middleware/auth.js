const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Unit, Role } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Token autentikasi tidak ditemukan', 'MISSING_TOKEN');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw ApiError.unauthorized('Token autentikasi kosong', 'INVALID_TOKEN');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Sesi login telah berakhir, silakan refresh token', 'TOKEN_EXPIRED');
    }
    throw ApiError.unauthorized('Token autentikasi tidak valid', 'INVALID_TOKEN');
  }

  const user = await User.findByPk(payload.sub, {
    paranoid: false,
    include: [
      {
        model: Unit,
        as: 'unit',
        paranoid: false,
        attributes: ['id_unit', 'nama_unit', 'nik_karyawan', 'workspace_id', 'deleted_at'],
      },
      {
        model: Role,
        as: 'role',
        paranoid: false,
        attributes: ['id_role', 'nama_role', 'izin_akses', 'deleted_at'],
      },
    ],
  });

  if (!user) {
    throw ApiError.unauthorized('Akun pengguna tidak ditemukan', 'USER_NOT_FOUND');
  }

  if (user.deleted_at) {
    throw ApiError.forbidden('Akun Anda telah dinonaktifkan oleh Admin', 'ACCOUNT_INACTIVE');
  }

  if (!user.role || user.role.deleted_at) {
    throw ApiError.forbidden('Role akun Anda tidak aktif atau tidak ditemukan', 'ROLE_INACTIVE');
  }

  const roleName = getRoleName(user);
  if (user.unit && user.unit.deleted_at && roleName !== ROLES.ADMIN) {
    throw ApiError.forbidden('Unit kerja Anda sedang nonaktif', 'UNIT_INACTIVE');
  }

  req.user = user;
  next();
});

module.exports = {
  authenticate,
};
