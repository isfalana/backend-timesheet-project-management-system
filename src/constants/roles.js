const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  KEPALA_UNIT: 'KEPALA_UNIT',
  STAFF: 'STAFF',
});

const ROLE_LIST = Object.values(ROLES);

module.exports = {
  ROLES,
  ROLE_LIST,
};
