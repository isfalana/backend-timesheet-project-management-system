const { Op } = require('sequelize');
const { sequelize, Project, ProjectMember, Unit, User, Role, Task } = require('../models');
const { ROLES, getRoleName } = require('../constants/roles');
const { TASK_STATUS } = require('../constants/statuses');
const ApiError = require('../utils/ApiError');
const { resolveUnitScope } = require('../middleware/authorize');
const { getPaginationParams, buildPaginationMeta } = require('../utils/pagination');
const { getTodayJakarta } = require('../utils/date');
const { recordActivity } = require('./audit.service');

// Aturan singkatan unit dipakai untuk membentuk kode project otomatis,
// misalnya "Teknologi Informasi" -> PRJ-IT-1 dan "Farmasi" -> PRJ-FAR-1.
const UNIT_CODE_RULES = [
  { test: /\b(TEKNOLOGI INFORMASI|INFORMASI TEKNOLOGI|IT)\b/, code: 'IT' },
  { test: /\bFARMASI\b/, code: 'FAR' },
  { test: /\bREKAM MEDIS\b/, code: 'RM' },
  { test: /\b(PUSDATA|PUSAT DATA)\b/, code: 'PSD' },
  { test: /\b(AKUNTANSI|KEUANGAN)\b/, code: 'KEU' },
  { test: /\b(SUMBER DAYA MANUSIA|SDM|HRD)\b/, code: 'HRD' },
  { test: /\b(PEMASARAN|MARKETING)\b/, code: 'MKT' },
  { test: /\b(LOGISTIK|GUDANG)\b/, code: 'LOG' },
  { test: /\b(PEMELIHARAAN|IPSRS)\b/, code: 'IPSRS' },
  { test: /\b(LABORATORIUM|LAB)\b/, code: 'LAB' },
  { test: /\b(RADIOLOGI|RAD)\b/, code: 'RAD' },
  { test: /\b(REHABILITASI MEDIK)\b/, code: 'RMED' },
  { test: /\b(FISIOTERAPI)\b/, code: 'FISIO' },
  { test: /\b(RAWAT INAP|RANAP)\b/, code: 'RANAP' },
  { test: /\b(RAWAT JALAN|RAJAL)\b/, code: 'RAJAL' },
  { test: /\b(KEPERAWATAN)\b/, code: 'KEP' },
  { test: /\b(SEKRETARIAT)\b/, code: 'SEK' },
  { test: /\b(DIREKSI)\b/, code: 'DIR' },
  { test: /\b(MANAJEMEN|MUTU)\b/, code: 'MNJ' },
  { test: /\b(GIZI)\b/, code: 'GIZ' },
  { test: /\b(LAUNDRY)\b/, code: 'LDR' },
  { test: /\b(IGD)\b/, code: 'IGD' },
  { test: /\b(ICU)\b/, code: 'ICU' },
  { test: /\b(CSSD)\b/, code: 'CSSD' },
  { test: /\b(UMUM)\b/, code: 'UM' },
];

const UNIT_NAME_STOPWORDS = new Set([
  'UNIT',
  'INSTALASI',
  'DEPARTEMEN',
  'BAGIAN',
  'DIVISI',
  'SEKSI',
  'SUBBAGIAN',
  'BIDANG',
  'KERJA',
  'RS',
  'RUMAH',
  'SAKIT',
]);

const normalizeUnitName = (name) =>
  String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const abbreviateUnitName = (name) => {
  const normalized = normalizeUnitName(name);
  if (!normalized) return 'UMUM';

  for (const rule of UNIT_CODE_RULES) {
    if (rule.test.test(normalized)) return rule.code;
  }

  const words = normalized
    .split(' ')
    .filter((word) => word && !UNIT_NAME_STOPWORDS.has(word));
  const source = words.length ? words : normalized.split(' ');

  if (source.length === 1) {
    const word = source[0];
    const consonants = word.replace(/[AEIOU]/g, '');
    const base = consonants.length >= 2 ? consonants : word;
    return base.slice(0, 3);
  }

  const initials = source.map((word) => word[0]).join('');
  return initials.length >= 2 ? initials.slice(0, 4) : source[0].slice(0, 3);
};

const buildProjectCode = async (unit, options = {}) => {
  const { transaction = null } = options;
  // Sumber utama: prefix resmi unit (Poin 4). Fallback ke aturan nama hanya untuk unit legacy
  // yang belum memiliki code_prefix (sebelum migration/backfill). Jangan ubah project lama.
  const officialPrefix = String(unit.code_prefix || '').trim().toUpperCase();
  const unitCode = officialPrefix || abbreviateUnitName(unit.nama_unit);
  const prefix = `PRJ-${unitCode}-`;

  const existing = await Project.findAll({
    attributes: ['code'],
    where: { code: { [Op.like]: `${prefix}%` } },
    paranoid: false,
    ...(transaction ? { transaction } : {}),
  });

  let maxSequence = 0;
  for (const row of existing) {
    const suffix = String(row.code || '').slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      maxSequence = Math.max(maxSequence, Number(suffix));
    }
  }

  return { code: `${prefix}${maxSequence + 1}`, unitCode };
};

const PROJECT_INCLUDE = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id_unit', 'nama_unit'],
  },
  {
    model: User,
    as: 'creator',
    attributes: ['id_nik', 'nama_karyawan', 'id_role'],
    include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
  },
];

const MEMBER_INCLUDE = [
  {
    model: User,
    as: 'user',
    attributes: ['id_nik', 'nama_karyawan', 'id_unit'],
    include: [
      { model: Role, as: 'role', attributes: ['id_role', 'nama_role'] },
      { model: Unit, as: 'unit', attributes: ['id_unit', 'nama_unit'] },
    ],
  },
  {
    model: User,
    as: 'creator',
    attributes: ['id_nik', 'nama_karyawan'],
  },
];

const canManageProjectMembers = (actor, project) => {
  const roleName = getRoleName(actor);
  if (roleName === ROLES.ADMIN) return true;
  return roleName === ROLES.KEPALA_UNIT && actor.id_unit && project.unit_id === actor.id_unit;
};

const getProjectMembership = async (projectId, userId) =>
  ProjectMember.findOne({ where: { project_id: projectId, user_id: userId } });

const assertProjectMembershipAccess = async (project, actor) => {
  if (getRoleName(actor) !== ROLES.STAFF) return null;
  if (!actor.id_unit || project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda tidak memiliki akses melihat project unit lain');
  }
  const membership = await getProjectMembership(project.id, actor.id_nik);
  if (!membership) {
    throw ApiError.forbidden('Anda bukan anggota project ini');
  }
  return membership;
};

const listProjects = async (query, actor) => {
  const { page, limit, offset, sortBy, sortOrder } = getPaginationParams(
    query,
    ['name', 'status', 'end_date', 'created_at', 'project_type', 'target_completion_percent', 'current_progress_percent'],
    'created_at'
  );

  const actorRole = getRoleName(actor);
  const scopedUnitId = resolveUnitScope(actor, query.unit_id);
  const where = {};
  if (scopedUnitId) where.unit_id = scopedUnitId;
  if (query.status) where.status = query.status;
  if (query.project_type) {
    const projectTypes =
      query.project_type === 'PROJECT'
        ? ['PROJECT', 'PROJECT_BASED', 'STANDARD']
        : [query.project_type];
    where[Op.and] = sequelize.where(
      sequelize.fn('UPPER', sequelize.col('project_type')),
      { [Op.in]: projectTypes },
    );
  }
  if (query.search) {
    where[Op.or] = [
      { name: { [Op.iLike]: `%${query.search}%` } },
      { code: { [Op.iLike]: `%${query.search}%` } },
    ];
  }

  const include = [...PROJECT_INCLUDE];
  if (actorRole === ROLES.STAFF) {
    if (!actor.id_unit) {
      return { items: [], meta: buildPaginationMeta(0, page, limit) };
    }
    where.unit_id = actor.id_unit;
    include.push({
      model: ProjectMember,
      as: 'projectMembers',
      attributes: [],
      where: { user_id: actor.id_nik },
      required: true,
    });
  }

  const { count, rows } = await Project.findAndCountAll({
    where,
    include,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });

  const projectIds = rows.map((p) => p.id);
  const today = getTodayJakarta();
  const taskStatsRaw = projectIds.length
    ? await Task.findAll({
        attributes: [
          'project_id',
          'status',
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [
            sequelize.fn(
              'SUM',
              sequelize.literal(
                `CASE WHEN deadline IS NOT NULL AND deadline < '${today}' AND status != '${TASK_STATUS.APPROVED}' THEN 1 ELSE 0 END`
              )
            ),
            'overdue_count',
          ],
        ],
        where: { project_id: projectIds },
        group: ['project_id', 'status'],
        raw: true,
      })
    : [];

  const statsMap = {};
  for (const row of taskStatsRaw) {
    if (!statsMap[row.project_id]) {
      statsMap[row.project_id] = {
        total_tasks: 0,
        overdue_tasks: 0,
        by_status: {
          DRAFT: 0,
          IN_PROGRESS: 0,
          SUBMITTED: 0,
          APPROVED: 0,
          REVISION: 0,
        },
      };
    }
    const c = Number(row.count);
    statsMap[row.project_id].total_tasks += c;
    statsMap[row.project_id].overdue_tasks += Number(row.overdue_count || 0);
    statsMap[row.project_id].by_status[row.status] = c;
  }

  const items = rows.map((p) => ({
    ...p.get({ plain: true }),
    stats: statsMap[p.id] || {
      total_tasks: 0,
      overdue_tasks: 0,
      by_status: { DRAFT: 0, IN_PROGRESS: 0, SUBMITTED: 0, APPROVED: 0, REVISION: 0 },
    },
  }));

  return {
    items,
    meta: buildPaginationMeta(count, page, limit),
  };
};

const getProjectById = async (id, actor) => {
  const project = await Project.findByPk(id, {
    include: [
      ...PROJECT_INCLUDE,
      {
        model: Task,
        as: 'tasks',
        attributes: [
          'id',
          'title',
          'status',
          'priority',
          'work_mode',
          'progress_percent',
          'estimated_minutes',
          'actual_minutes',
          'deadline',
          'assignee_id',
        ],
        include: [
          {
            model: User,
            as: 'assignee',
            attributes: ['id_nik', 'nama_karyawan'],
          },
        ],
      },
    ],
  });

  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  const roleName = getRoleName(actor);
  if (roleName !== ROLES.ADMIN && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda tidak memiliki akses melihat project unit lain');
  }

  const membership = await getProjectMembership(project.id, actor.id_nik);
  if (roleName === ROLES.STAFF && !membership) {
    throw ApiError.forbidden('Anda bukan anggota project ini');
  }

  const plain = project.get({ plain: true });
  plain.my_membership = membership
    ? { membership_role: membership.membership_role }
    : null;
  return plain;
};

const previewProjectCode = async (query, actor) => {
  const unitId =
    getRoleName(actor) === ROLES.ADMIN
      ? query.unit_id || actor.id_unit
      : resolveUnitScope(actor, query.unit_id);

  if (!unitId) {
    throw ApiError.badRequest('unit_id wajib diisi untuk melihat kode project');
  }

  const unit = await Unit.findByPk(unitId);
  if (!unit) {
    throw ApiError.badRequest('Unit kerja tidak ditemukan atau nonaktif');
  }

  const { code, unitCode } = await buildProjectCode(unit);
  return { code, unit_id: unit.id_unit, unit_code: unitCode };
};

const isProjectCodeUniqueError = (err) => {
  if (!err || err.name !== 'SequelizeUniqueConstraintError') return false;
  const fields = err.fields || {};
  if (fields.code) return true;
  return Array.isArray(err.errors) && err.errors.some((e) => e.path === 'code');
};

const createProject = async (payload, actor, ipAddress = null) => {
  const actorRole = getRoleName(actor);
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.KEPALA_UNIT) {
    throw ApiError.forbidden('Anda tidak memiliki akses untuk membuat project');
  }
  const unitId =
    actorRole === ROLES.ADMIN
      ? payload.unit_id || actor.id_unit
      : resolveUnitScope(actor, payload.unit_id);

  if (!unitId) {
    throw ApiError.badRequest('unit_id wajib diisi untuk membuat project');
  }

  if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
    throw ApiError.badRequest('Tanggal selesai project tidak boleh lebih awal dari tanggal mulai');
  }

  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await sequelize.transaction(async (t) => {
        // Kunci row unit agar create project pada unit yang sama terserialisasi.
        // Ini menutup race window antara perhitungan kode dan insert.
        const unit = await Unit.findByPk(unitId, {
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (!unit) {
          throw ApiError.badRequest('Unit kerja tidak ditemukan atau nonaktif');
        }

        const { code } = await buildProjectCode(unit, { transaction: t });

        const project = await Project.create(
          {
            unit_id: unitId,
            name: payload.name,
            code,
            description: payload.description || null,
            project_type: payload.project_type,
            start_date: payload.start_date || null,
            end_date: payload.end_date || null,
            target_completion_percent:
              payload.target_completion_percent !== undefined ? payload.target_completion_percent : 100,
            current_progress_percent:
              payload.current_progress_percent !== undefined ? payload.current_progress_percent : 0,
            status: payload.status,
            created_by: actor.id_nik,
          },
          { transaction: t }
        );

        await recordActivity({
          userId: actor.id_nik,
          action: 'PROJECT_CREATED',
          entityType: 'project',
          entityId: project.id,
          metadata: { name: project.name, unit_id: project.unit_id, project_type: project.project_type },
          ipAddress,
          transaction: t,
        });

        return Project.findByPk(project.id, { include: PROJECT_INCLUDE, transaction: t });
      });
    } catch (err) {
      const isCodeConflict = isProjectCodeUniqueError(err);
      if (isCodeConflict && attempt < maxAttempts - 1) {
        // Safety net: retry terbatas untuk konflik kode (mis. race/collision lintas-unit prefix).
        continue;
      }
      if (isCodeConflict) {
        throw ApiError.conflict(
          'Kode project bentrok saat disimpan. Muat ulang dan coba lagi. Jika terjadi berulang, periksa konfigurasi kode/prefix unit.',
          null,
          'PROJECT_CODE_CONFLICT'
        );
      }
      throw err;
    }
  }

  throw ApiError.conflict('Kode project bentrok saat disimpan. Silakan coba lagi.', null, 'PROJECT_CODE_CONFLICT');
};

const updateProject = async (id, payload, actor, ipAddress = null) => {
  const project = await Project.findByPk(id);
  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  const actorRole = getRoleName(actor);
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.KEPALA_UNIT) {
    throw ApiError.forbidden('Anda tidak memiliki akses untuk mengubah project');
  }
  if (actorRole === ROLES.KEPALA_UNIT && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda hanya dapat mengubah project di unit Anda');
  }

  const nextStart = payload.start_date !== undefined ? payload.start_date : project.start_date;
  const nextEndDate = payload.end_date !== undefined ? payload.end_date : project.end_date;
  if (nextStart && nextEndDate && nextEndDate < nextStart) {
    throw ApiError.badRequest('Tanggal selesai project tidak boleh lebih awal dari tanggal mulai');
  }

  await project.update(payload);

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_UPDATED',
    entityType: 'project',
    entityId: project.id,
    metadata: payload,
    ipAddress,
  });

  return Project.findByPk(project.id, { include: PROJECT_INCLUDE });
};

const deleteProject = async (id, actor, ipAddress = null) => {
  const project = await Project.findByPk(id);
  if (!project) {
    throw ApiError.notFound('Project tidak ditemukan');
  }

  const actorRole = getRoleName(actor);
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.KEPALA_UNIT) {
    throw ApiError.forbidden('Anda tidak memiliki akses untuk menghapus project');
  }
  if (actorRole === ROLES.KEPALA_UNIT && project.unit_id !== actor.id_unit) {
    throw ApiError.forbidden('Anda hanya dapat menghapus project di unit Anda');
  }

  await project.destroy();

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_DELETED',
    entityType: 'project',
    entityId: id,
    ipAddress,
  });
};

const listProjectMembers = async (projectId, actor) => {
  const project = await Project.findByPk(projectId);
  if (!project) throw ApiError.notFound('Project tidak ditemukan');
  if (!canManageProjectMembers(actor, project)) {
    throw ApiError.forbidden('Anda tidak memiliki akses mengelola anggota project ini');
  }

  const members = await ProjectMember.findAll({
    where: { project_id: projectId },
    include: MEMBER_INCLUDE,
    order: [['created_at', 'ASC']],
  });
  return members;
};

const addProjectMember = async (projectId, payload, actor, ipAddress = null) => {
  const project = await Project.findByPk(projectId);
  if (!project) throw ApiError.notFound('Project tidak ditemukan');
  if (!canManageProjectMembers(actor, project)) {
    throw ApiError.forbidden('Anda tidak memiliki akses mengelola anggota project ini');
  }

  const user = await User.findByPk(payload.user_id, {
    include: [{ model: Role, as: 'role', attributes: ['id_role', 'nama_role'] }],
  });
  // User memakai soft-delete (deleted_at), bukan kolom is_active.
  if (!user || user.deleted_at) {
    throw ApiError.badRequest('User tidak ditemukan atau tidak aktif');
  }
  if (user.id_unit !== project.unit_id) {
    throw ApiError.badRequest('User harus berada pada unit yang sama dengan project');
  }

  const existing = await getProjectMembership(projectId, payload.user_id);
  if (existing) {
    throw ApiError.badRequest('User sudah menjadi anggota project ini');
  }

  const member = await ProjectMember.create({
    project_id: projectId,
    user_id: payload.user_id,
    membership_role: payload.membership_role,
    created_by: actor.id_nik,
  });

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_MEMBER_ADDED',
    entityType: 'project_member',
    entityId: member.id,
    metadata: { project_id: projectId, user_id: payload.user_id, membership_role: payload.membership_role },
    ipAddress,
  });

  return ProjectMember.findByPk(member.id, { include: MEMBER_INCLUDE });
};

const updateProjectMember = async (projectId, userId, payload, actor, ipAddress = null) => {
  const project = await Project.findByPk(projectId);
  if (!project) throw ApiError.notFound('Project tidak ditemukan');
  if (!canManageProjectMembers(actor, project)) {
    throw ApiError.forbidden('Anda tidak memiliki akses mengelola anggota project ini');
  }

  const member = await getProjectMembership(projectId, userId);
  if (!member) throw ApiError.notFound('Anggota project tidak ditemukan');

  await member.update({ membership_role: payload.membership_role });

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_MEMBER_UPDATED',
    entityType: 'project_member',
    entityId: member.id,
    metadata: { project_id: projectId, user_id: userId, membership_role: payload.membership_role },
    ipAddress,
  });

  return ProjectMember.findByPk(member.id, { include: MEMBER_INCLUDE });
};

const removeProjectMember = async (projectId, userId, actor, ipAddress = null) => {
  const project = await Project.findByPk(projectId);
  if (!project) throw ApiError.notFound('Project tidak ditemukan');
  if (!canManageProjectMembers(actor, project)) {
    throw ApiError.forbidden('Anda tidak memiliki akses mengelola anggota project ini');
  }

  const member = await getProjectMembership(projectId, userId);
  if (!member) throw ApiError.notFound('Anggota project tidak ditemukan');

  await member.destroy();

  await recordActivity({
    userId: actor.id_nik,
    action: 'PROJECT_MEMBER_REMOVED',
    entityType: 'project_member',
    entityId: member.id,
    metadata: { project_id: projectId, user_id: userId },
    ipAddress,
  });
};

module.exports = {
  listProjects,
  getProjectById,
  previewProjectCode,
  createProject,
  updateProject,
  deleteProject,
  listProjectMembers,
  addProjectMember,
  updateProjectMember,
  removeProjectMember,
  getProjectMembership,
  assertProjectMembershipAccess,
};
