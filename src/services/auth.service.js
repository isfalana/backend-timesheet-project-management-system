const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const env = require('../config/env');
const { sequelize, User, Unit, RefreshToken } = require('../models');
const ApiError = require('../utils/ApiError');
const { recordActivity } = require('./audit.service');

const hashRefreshToken = (rawToken) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      unit_id: user.unit_id,
      username: user.username,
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
      user_id: userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
      ip_address: ipAddress,
    },
    transaction ? { transaction } : undefined
  );

  return { rawToken, record };
};

const buildUserPayload = async (userId) => {
  return User.findByPk(userId, {
    include: [
      {
        model: Unit,
        as: 'unit',
        attributes: ['id', 'name', 'code', 'workspace_id', 'is_active'],
      },
    ],
  });
};

const login = async ({ identifier, password, userAgent = null, ipAddress = null }) => {
  const normalized = identifier.trim();
  const userWithPass = await User.scope('withPassword').findOne({
    where: {
      [Op.or]: [{ username: normalized }, { email: normalized.toLowerCase() }],
    },
    include: [
      {
        model: Unit,
        as: 'unit',
        attributes: ['id', 'name', 'code', 'workspace_id', 'is_active'],
      },
    ],
  });

  if (!userWithPass) {
    throw ApiError.unauthorized('Username/email atau kata sandi salah', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, userWithPass.password_hash);
  if (!isPasswordValid) {
    throw ApiError.unauthorized('Username/email atau kata sandi salah', 'INVALID_CREDENTIALS');
  }

  if (!userWithPass.is_active) {
    throw ApiError.forbidden('Akun Anda dinonaktifkan. Hubungi Admin.', 'ACCOUNT_INACTIVE');
  }

  if (userWithPass.unit && !userWithPass.unit.is_active && userWithPass.role !== 'ADMIN') {
    throw ApiError.forbidden('Unit kerja Anda sedang nonaktif.', 'UNIT_INACTIVE');
  }

  await userWithPass.update({ last_login_at: new Date() });

  const accessToken = generateAccessToken(userWithPass);
  const { rawToken: refreshToken } = await issueRefreshToken({
    userId: userWithPass.id,
    userAgent,
    ipAddress,
  });

  await recordActivity({
    userId: userWithPass.id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: userWithPass.id,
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
      // Reuse detection: revoke all active refresh tokens outside the rolled-back transaction so revocation persists
      await RefreshToken.update(
        { revoked_at: new Date() },
        {
          where: { user_id: existing.user_id, revoked_at: null },
        }
      );
      throw ApiError.unauthorized('Refresh token telah digunakan ulang dan dicabut demi keamanan', 'TOKEN_REUSE_DETECTED');
    }

    if (new Date(existing.expires_at) <= new Date()) {
      await existing.update({ revoked_at: new Date() }, { transaction: t });
      throw ApiError.unauthorized('Refresh token telah kedaluwarsa, silakan login ulang', 'REFRESH_TOKEN_EXPIRED');
    }

    const user = await User.findByPk(existing.user_id, {
      include: [
        {
          model: Unit,
          as: 'unit',
          attributes: ['id', 'name', 'code', 'workspace_id', 'is_active'],
        },
      ],
      transaction: t,
    });

    if (!user || !user.is_active) {
      throw ApiError.forbidden('Akun tidak aktif atau tidak ditemukan', 'ACCOUNT_INACTIVE');
    }

    if (user.unit && !user.unit.is_active && user.role !== 'ADMIN') {
      throw ApiError.forbidden('Unit kerja Anda sedang nonaktif', 'UNIT_INACTIVE');
    }

    const { rawToken: newRefreshToken, record: newRecord } = await issueRefreshToken({
      userId: user.id,
      userAgent,
      ipAddress,
      transaction: t,
    });

    await existing.update(
      {
        revoked_at: new Date(),
        replaced_by_token_id: newRecord.id,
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
    { where: { user_id: userId, revoked_at: null } }
  );
  await recordActivity({
    userId,
    action: 'USER_LOGOUT_ALL',
    entityType: 'user',
    entityId: userId,
    ipAddress,
  });
};

const getProfile = async (userId) => {
  const user = await buildUserPayload(userId);
  if (!user) {
    throw ApiError.notFound('Profil pengguna tidak ditemukan');
  }
  return user;
};

const updateProfile = async (userId, payload, ipAddress = null) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  const updates = {};
  if (payload.full_name !== undefined) updates.full_name = payload.full_name;
  if (payload.email !== undefined) updates.email = payload.email.toLowerCase();
  if (payload.position !== undefined) updates.position = payload.position;
  if (payload.phone !== undefined) updates.phone = payload.phone;

  await user.update(updates);
  await recordActivity({
    userId,
    action: 'PROFILE_UPDATED',
    entityType: 'user',
    entityId: userId,
    metadata: Object.keys(updates),
    ipAddress,
  });

  return buildUserPayload(userId);
};

const changePassword = async (userId, { current_password, new_password }, ipAddress = null) => {
  const user = await User.scope('withPassword').findByPk(userId);
  if (!user) {
    throw ApiError.notFound('Pengguna tidak ditemukan');
  }

  const valid = await bcrypt.compare(current_password, user.password_hash);
  if (!valid) {
    throw ApiError.badRequest('Kata sandi saat ini salah', null, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await bcrypt.hash(new_password, 10);

  await sequelize.transaction(async (t) => {
    await user.update(
      {
        password_hash: newHash,
        must_change_password: false,
      },
      { transaction: t }
    );
    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { user_id: userId, revoked_at: null }, transaction: t }
    );
    await recordActivity({
      userId,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userId,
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
