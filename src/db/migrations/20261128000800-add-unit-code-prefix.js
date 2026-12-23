'use strict';

const RULES = [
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
const STOPWORDS = new Set(['UNIT','INSTALASI','DEPARTEMEN','BAGIAN','DIVISI','SEKSI','SUBBAGIAN','BIDANG','KERJA','RS','RUMAH','SAKIT']);
const normalizeUnitName = (name) => String(name || '').toUpperCase().replace(/[^A-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const abbreviateUnitName = (name) => {
  const normalized = normalizeUnitName(name);
  if (!normalized) return null;
  for (const rule of RULES) {
    if (rule.test.test(normalized)) return rule.code;
  }
  const words = normalized.split(' ').filter((w) => w && !STOPWORDS.has(w));
  const source = words.length ? words : normalized.split(' ');
  if (source.length === 1) {
    const word = source[0];
    const consonants = word.replace(/[AEIOU]/g, '');
    const base = consonants.length >= 2 ? consonants : word;
    return base.slice(0, 3);
  }
  const initials = source.map((w) => w[0]).join('');
  return initials.length >= 2 ? initials.slice(0, 4) : source[0].slice(0, 3);
};

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // STAGED/SAFE: tambah kolom nullable dulu, backfill deterministik, lalu validasi.
    // Jangan jalankan di production tanpa review data. Tidak mengubah project.code lama.
    await queryInterface.addColumn('unit', 'code_prefix', {
      type: Sequelize.STRING(20),
      allowNull: true,
    });

    const [units] = await queryInterface.sequelize.query(
      'SELECT id_unit, nama_unit, code_prefix, deleted_at FROM unit ORDER BY created_at ASC, id_unit ASC'
    );

    const used = new Map(); // prefix -> {id_unit,nama_unit}
    const unresolved = [];
    const collisions = [];

    for (const unit of units) {
      if (unit.code_prefix) {
        const pfx = String(unit.code_prefix).trim().toUpperCase();
        const prev = used.get(pfx);
        if (prev && prev.id_unit !== unit.id_unit) collisions.push({ prefix: pfx, existing: prev, conflict: { id_unit: unit.id_unit, nama_unit: unit.nama_unit } });
        used.set(pfx, { id_unit: unit.id_unit, nama_unit: unit.nama_unit });
        continue;
      }
      const suggested = abbreviateUnitName(unit.nama_unit);
      if (!suggested) {
        unresolved.push({ id_unit: unit.id_unit, nama_unit: unit.nama_unit, reason: 'nama_unit tidak dapat dipetakan' });
        continue;
      }
      const prev = used.get(suggested);
      if (prev) {
        collisions.push({ prefix: suggested, existing: prev, conflict: { id_unit: unit.id_unit, nama_unit: unit.nama_unit } });
        continue;
      }
      used.set(suggested, { id_unit: unit.id_unit, nama_unit: unit.nama_unit });
      await queryInterface.sequelize.query(
        'UPDATE unit SET code_prefix = :pfx WHERE id_unit = :id AND code_prefix IS NULL',
        { replacements: { pfx: suggested, id: unit.id_unit } }
      );
    }

    // Cek ulang setelah backfill.
    const [dupes] = await queryInterface.sequelize.query(`
      SELECT code_prefix, COUNT(*)::int AS total
      FROM unit
      WHERE code_prefix IS NOT NULL
      GROUP BY code_prefix
      HAVING COUNT(*) > 1
      ORDER BY total DESC, code_prefix ASC
      LIMIT 20
    `);
    const [nullUnits] = await queryInterface.sequelize.query(`
      SELECT id_unit, nama_unit, deleted_at
      FROM unit
      WHERE code_prefix IS NULL
      ORDER BY id_unit ASC
      LIMIT 50
    `);

    if (dupes.length > 0 || collisions.length > 0 || unresolved.length > 0 || nullUnits.length > 0) {
      const details = {
        duplicate_prefixes: dupes,
        collisions,
        unresolved,
        null_units: nullUnits,
      };
      throw new Error(
        'Migrasi dibatalkan: data unit belum aman untuk code_prefix unik/resmi. ' +
          'Perbaiki/tetapkan prefix secara manual lalu jalankan ulang migration di DB test/target. ' +
          'Detail: ' + JSON.stringify(details)
      );
    }

    await queryInterface.addIndex('unit', ['code_prefix'], {
      name: 'uq_unit_code_prefix',
      unique: true,
    });

    // Aman karena tidak ada NULL/duplikat yang tersisa (sudah diverifikasi di atas).
    await queryInterface.changeColumn('unit', 'code_prefix', {
      type: Sequelize.STRING(20),
      allowNull: false,
    });
  },

  async down(queryInterface, Sequelize) {
    // Rollback skema saja; tidak mengubah project.code.
    try {
      await queryInterface.changeColumn('unit', 'code_prefix', { type: Sequelize.STRING(20), allowNull: true });
    } catch {
      // ignore: kolom mungkin sudah nullable/tidak ada
    }
    try {
      await queryInterface.removeIndex('unit', 'uq_unit_code_prefix');
    } catch {
      // ignore: index mungkin sudah tidak ada
    }
    await queryInterface.removeColumn('unit', 'code_prefix');
  },
};
