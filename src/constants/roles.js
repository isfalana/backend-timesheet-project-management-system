const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  KEPALA_UNIT: 'KEPALA_UNIT',
  STAFF: 'STAFF',
});

const ROLE_LIST = Object.values(ROLES);

const getRoleName = (user) => {
  if (!user) return null;
  if (typeof user.role === 'string') {
    const r = user.role.toUpperCase().replace(/\s+/g, '_');
    if (r === 'ADMINISTRATOR') return ROLES.ADMIN;
    return r;
  }
  const raw = user.role?.nama_role || '';
  const upper = raw.toUpperCase().replace(/\s+/g, '_');
  if (upper === 'ADMINISTRATOR' || upper === 'ADMIN') return ROLES.ADMIN;
  if (upper === 'KEPALA_UNIT') return ROLES.KEPALA_UNIT;
  if (upper === 'STAFF' || upper === 'USER') return ROLES.STAFF;
  return upper || null;
};

module.exports = {
  ROLES,
  ROLE_LIST,
  getRoleName,
};
