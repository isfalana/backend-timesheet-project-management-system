const { ROLES, getRoleName } = require('../constants/roles');
const ApiError = require('../utils/ApiError');

const requireRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized());
  }
  const roleName = getRoleName(req.user);
  if (!allowedRoles.includes(roleName)) {
    return next(ApiError.forbidden('Role Anda tidak memiliki izin untuk mengakses resource ini'));
  }
  return next();
};

/**
 * Ensures Kepala Unit / Staff always have a unit assigned when performing unit-scoped operations.
 * Admin can query any unit or omit unit_id for global view.
 */
const resolveUnitScope = (user, requestedUnitId = null) => {
  if (getRoleName(user) === ROLES.ADMIN) {
    return requestedUnitId || null;
  }

  if (!user.id_unit) {
    throw ApiError.forbidden('Akun Anda belum ditempatkan pada unit kerja manapun', 'UNIT_NOT_ASSIGNED');
  }

  if (requestedUnitId && requestedUnitId !== user.id_unit) {
    throw ApiError.forbidden('Anda tidak memiliki akses ke data unit lain', 'CROSS_UNIT_FORBIDDEN');
  }

  return user.id_unit;
};

module.exports = {
  requireRoles,
  resolveUnitScope,
};
