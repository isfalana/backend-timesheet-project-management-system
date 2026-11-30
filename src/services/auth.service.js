const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sequelize, User, Unit, Role, RefreshToken } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const ApiError = require('../utils/ApiError');
const { recordActivity } = require('./audit.service');

const AUTH_USER_INCLUDE = [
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
];

const hashRefreshToken = (rawToken) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user.id_nik,
      id_role: user.id_role,
      role: getRoleName(user),
      id_unit: user.id_unit,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
};

const issueRefreshToken = async ({ userId, userAgent = null, ipAddress = null, transaction = null }) => {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const record = await RefreshToken.create(
    {
      id_nik: userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
      ip_address: ipAddress,
    },
    transaction ? { transaction } : undefined
  );

  return { rawToken, record };
};

const buildUserPayload = async (idNik) => {
  return User.findByPk(idNik, {
    include: [
      {
        model: Unit,
        as: 'unit',
        attributes: ['id_unit', 'nama_unit', 'nik_karyawan', 'workspace_id'],
      },
      {
        model: Role,
        as: 'role',
        attributes: ['id_role', 'nama_role', 'izin_akses'],
      },
    ],
  });
};

const login = async ({ idNik, password, userAgent = null, ipAddress = null }) => {
  const normalizedNik = idNik.trim();
  const userWithPass = await User.scope('withPassword').findByPk(normalizedNik, {
    paranoid: false,
    include: AUTH_USER_INCLUDE,
  });

  if (!userWithPass) {
    throw ApiError.unauthorized('id_nik atau kata sandi salah', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, userWithPass.password);
  if (!isPasswordValid) {
    throw ApiError.unauthorized('id_nik atau kata sandi salah', 'INVALID_CREDENTIALS');
  }

  if (userWithPass.deleted_at) {
    throw ApiError.forbidden('Akun Anda dinonaktifkan. Hubungi Admin.', 'ACCOUNT_INACTIVE');
  }

  if (!userWithPass.role || userWithPass.role.deleted_at) {
    throw ApiError.forbidden('Role akun Anda sedang nonaktif.', 'ROLE_INACTIVE');
  }

  const roleName = getRoleName(userWithPass);
  if (userWithPass.unit && userWithPass.unit.deleted_at && roleName !== ROLES.ADMIN) {
    throw ApiError.forbidden('Unit kerja Anda sedang nonaktif.', 'UNIT_INACTIVE');
  }

  await userWithPass.update({ last_login: new Date() });

  const accessToken = generateAccessToken(userWithPass);
  const { rawToken: refreshToken } = await issueRefreshToken({
    userId: userWithPass.id_nik,
    userAgent,
    ipAddress,
  });

  await recordActivity({
    userId: userWithPass.id_nik,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: userWithPass.id_nik,
    ipAddress,
  });

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: env.JWT_ACCESS_EXPIRES_IN,
    user: userWithPass.toSafeJSON(),
  };
};

const refresh = async ({ refreshToken, userAgent = null, ipAddress = null }) => {
  const tokenHash = hashRefreshToken(refreshToken);

  return sequelize.transaction(async (t) => {
    const existing = await RefreshToken.findOne({
      where: { token_hash: tokenHash },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!existing) {
      throw ApiError.unauthorized('Refresh token tidak valid', 'INVALID_REFRESH_TOKEN');
    }

    if (existing.revoked_at) {
      await RefreshToken.update(
        { revoked_at: new Date() },
        { where: { id_nik: existing.id_nik, revoked_at: null } }
      );
      throw ApiError.unauthorized('Refresh token telah digunakan ulang dan dicabut demi keamanan', 'TOKEN_REUSE_DETECTED');
    }

    if (new Date(existing.expires_at) <= new Date()) {
      await existing.update({ revoked_at: new Date() }, { transaction: t });
      throw ApiError.unauthorized('Refresh token telah kedaluwarsa, silakan login ulang', 'REFRESH_TOKEN_EXPIRED');
    }

    const user = await User.findByPk(existing.id_nik, {
      paranoid: false,
      include: AUTH_USER_INCLUDE,
      transaction: t,
    });

    if (!user || user.deleted_at) {
      throw ApiError.forbidden('Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_INACTIVE');
    }

    if (!user.role || user.role.deleted_at) {
      throw ApiError.forbidden('Role akun Anda sedang nonaktif', 'ROLE_INACTIVE');
    }

    const roleName = getRoleName(user);
    if (user.unit && user.unit.deleted_at && roleName !== ROLES.ADMIN) {
      throw ApiError.forbidden('Unit kerja Anda sedang nonaktif', 'UNIT_INACTIVE');
    }

    const { rawToken: newRefreshToken, record: newRecord } = await issueRefreshToken({
      userId: user.id_nik,
      userAgent,
      ipAddress,
      transaction: t,
    });

    await existing.update(
      {
        revoked_at: new Date(),
        replaced_by_token_id: newRecord.id_session,
      },
      { transaction: t }
    );

    const accessToken = generateAccessToken(user);

    return {
      access_token: accessToken,
      refresh_token: newRefreshToken,
      token_type: 'Bearer',
      expires_in: env.JWT_ACCESS_EXPIRES_IN,
      user: user.toSafeJSON(),
    };
  });
};

const logout = async ({ refreshToken, userId = null, ipAddress = null }) => {
  const tokenHash = hashRefreshToken(refreshToken);
  const existing = await RefreshToken.findOne({ where: { token_hash: tokenHash } });
  if (existing && !existing.revoked_at) {
    await existing.update({ revoked_at: new Date() });
  }
  if (userId) {
    await recordActivity({
      userId,
      action: 'USER_LOGOUT',
      entityType: 'user',
      entityId: userId,
      ipAddress,
    });
  }
};

const logoutAll = async (userId, ipAddress = null) => {
  await RefreshToken.update(
    { revoked_at: new Date() },
    { where: { id_nik: userId, revoked_at: null } }
  );
  await recordActivity({
    userId,
    action: 'USER_LOGOUT_ALL',
    entityType: 'user',
    entityId: userId,
    ipAddress,
  });
};

const getProfile = async (idNik) => {
  const user = await buildUserPayload(idNik);
  if (!user) {
    throw ApiError.notFound('Profil pengguna tidak ditemukan');
  }
  return user;
};

const updateProfile = async (idNik, payload, ipAddress = null) => {
  const user = await User.findByPk(idNik);
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  const updates = {};
  if (payload.nama_karyawan !== undefined) updates.nama_karyawan = payload.nama_karyawan;

  await user.update(updates);
  await recordActivity({
    userId: idNik,
    action: 'PROFILE_UPDATED',
    entityType: 'user',
    entityId: idNik,
    metadata: Object.keys(updates),
    ipAddress,
  });

  return buildUserPayload(idNik);
};

const changePassword = async (idNik, { current_password, new_password }, ipAddress = null) => {
  const user = await User.scope('withPassword').findByPk(idNik);
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  const valid = await bcrypt.compare(current_password, user.password);
  if (!valid) {
    throw ApiError.badRequest('Kata sandi saat ini salah', null, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await bcrypt.hash(new_password, 10);

  await sequelize.transaction(async (t) => {
    await user.update({ password: newHash }, { transaction: t });
    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { id_nik: idNik, revoked_at: null }, transaction: t }
    );
    await recordActivity({
      userId: idNik,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: idNik,
      ipAddress,
      transaction: t,
    });
  });
};

module.exports = {
  login,
  refresh,
  logout,
  logoutAll,
  getProfile,
  updateProfile,
  changePassword,
};
