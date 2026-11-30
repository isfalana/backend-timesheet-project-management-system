const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Unit } = require('../models');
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
    include: [
      {
        model: Unit,
        as: 'unit',
        attributes: ['id', 'name', 'code', 'is_active', 'workspace_id'],
      },
    ],
  });

  if (!user) {
    throw ApiError.unauthorized('Akun pengguna tidak ditemukan', 'USER_NOT_FOUND');
  }

  if (!user.is_active) {
    throw ApiError.forbidden('Akun Anda telah dinonaktifkan oleh Admin', 'ACCOUNT_INACTIVE');
  }

  if (user.unit && !user.unit.is_active && user.role !== 'ADMIN') {
    throw ApiError.forbidden('Unit kerja Anda sedang nonaktif', 'UNIT_INACTIVE');
  }

  req.user = user;
  next();
});

module.exports = {
  authenticate,
};
