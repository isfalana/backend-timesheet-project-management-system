'use strict';

const bcrypt = require('bcryptjs');

const IDS = {
  WORKSPACE_RSPC: 'WS2611300001',

  ROLE_ADMIN: 'ROLE-001',
  ROLE_KEPALA_UNIT: 'ROLE-002',
  ROLE_STAFF: 'ROLE-003',

  UNIT_IT: 'UNIT-001',
  UNIT_RM: 'UNIT-002',
  UNIT_PUSDATA: 'UNIT-003',

  NIK_ADMIN: '100001',
  NIK_KEPALA_IT: '100002',
  NIK_STAFF_IT_1: '100003',
  NIK_STAFF_IT_2: '100004',
  NIK_KEPALA_RM: '100005',
  NIK_STAFF_RM_1: '100006',
  NIK_KEPALA_PUSDATA: '100007',

  TPL_GLOBAL_DAILY: 'TPL2611300001',
  TPL_IT_BACKUP: 'TPL2611300002',
  TPL_RM_VERIF: 'TPL2611300003',

  PROJ_IT_TIMESHEET: 'PRJ2611300001',
  PROJ_IT_ROUTINE: 'PRJ2611300002',
  PROJ_RM_AUDIT: 'PRJ2611300003',

  PMB_IT_TS_STAFF1: 'PMB2611300001',
  PMB_IT_RT_STAFF2: 'PMB2611300002',
  PMB_RM_AD_STAFF1: 'PMB2611300003',

  TASK_IT_DASHBOARD: 'TSK2611300001',
  TASK_IT_BACKUP: 'TSK2611300002',
  TASK_RM_KLPCM: 'TSK2611300003',

  SUBTASK_1: 'SUB2611300001',
  SUBTASK_2: 'SUB2611300002',

  WORKLOG_1: 'WL2611300001',
  WORKLOG_2: 'WL2611300002',

  HIST_1: 'HIST2611300001',
  HIST_2: 'HIST2611300002',

  CMT_1: 'CMT2611300001',

  NTF_1: 'NTF2611300001',
  NTF_2: 'NTF2611300002',
};

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Permata123!', 10);

    await queryInterface.sequelize.transaction(async (transaction) => {
      const insertOptions = { ignoreDuplicates: true, transaction };

      // 1. Workspace
      await queryInterface.bulkInsert(
        'workspace',
        [
          {
            id: IDS.WORKSPACE_RSPC,
            name: 'Rumah Sakit Permata Cirebon',
            code: 'RSPC',
            description: 'Workspace utama pengelolaan Timesheet dan Project Management RS Permata Cirebon',
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 1b. Prioritas (juga di-seed di sini agar aman setelah TRUNCATE)
      await queryInterface.bulkInsert(
        'prioritas',
        [
          {
            id_prioritas: 'P-01',
            nama_prioritas: 'Kritis',
            urutan: 1,
            batas_sisa_hari: 0,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          {
            id_prioritas: 'P-02',
            nama_prioritas: 'Tinggi',
            urutan: 2,
            batas_sisa_hari: 1,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          {
            id_prioritas: 'P-03',
            nama_prioritas: 'Sedang',
            urutan: 3,
            batas_sisa_hari: 3,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
          {
            id_prioritas: 'P-04',
            nama_prioritas: 'Rendah',
            urutan: 4,
            batas_sisa_hari: 7,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      const rolePerms = {
        ADMIN: [
          'workspace:manage',
          'unit:manage',
          'role:manage',
          'user:manage',
          'template:manage_global',
          'project:manage_all',
          'task:manage_all',
          'task:approve',
          'worklog:manage_all',
          'dashboard:global',
          'report:global_export',
          'settings:manage',
        ],
        KEPALA_UNIT: [
          'unit:view_own',
          'template:manage_unit',
          'project:manage_unit',
          'task:manage_unit',
          'task:approve_unit',
          'worklog:view_unit',
          'worklog:review_unit',
          'dashboard:unit',
          'report:unit_export',
        ],
        STAFF: [
          'project:view_unit',
          'task:view_own',
          'task:create_own',
          'task:update_own',
          'subtask:manage_own',
          'worklog:manage_own',
          'dashboard:own',
          'profile:manage_own',
        ],
      };

      // 2. Role
      await queryInterface.bulkInsert(
        'role',
        [
          {
            id_role: IDS.ROLE_ADMIN,
            nama_role: 'ADMIN',
            deskripsi: 'Akses penuh ke seluruh unit, manajemen akun, pengaturan sistem, dan laporan global',
            permissions: JSON.stringify(rolePerms.ADMIN),
            izin_akses: JSON.stringify(rolePerms.ADMIN),
            created_at: now,
            updated_at: now,
          },
          {
            id_role: IDS.ROLE_KEPALA_UNIT,
            nama_role: 'KEPALA_UNIT',
            deskripsi: 'Monitoring tim unit, alokasi tugas, approval pekerjaan submitted, dan review revisi',
            permissions: JSON.stringify(rolePerms.KEPALA_UNIT),
            izin_akses: JSON.stringify(rolePerms.KEPALA_UNIT),
            created_at: now,
            updated_at: now,
          },
          {
            id_role: IDS.ROLE_STAFF,
            nama_role: 'STAFF',
            deskripsi: 'Pelaksana tugas project & rutin, pengisian worklog harian, update progres, dan catatan kendala',
            permissions: JSON.stringify(rolePerms.STAFF),
            izin_akses: JSON.stringify(rolePerms.STAFF),
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 3. Unit (Awalnya nik_karyawan diset null sebelum user dibuat)
      await queryInterface.bulkInsert(
        'unit',
        [
          {
            id_unit: IDS.UNIT_IT,
            workspace_id: IDS.WORKSPACE_RSPC,
            nik_karyawan: null,
            nama_unit: 'Teknologi Informasi',
            code_prefix: 'IT',
            created_at: now,
            updated_at: now,
          },
          {
            id_unit: IDS.UNIT_RM,
            workspace_id: IDS.WORKSPACE_RSPC,
            nik_karyawan: null,
            nama_unit: 'Rekam Medis',
            code_prefix: 'RM',
            created_at: now,
            updated_at: now,
          },
          {
            id_unit: IDS.UNIT_PUSDATA,
            workspace_id: IDS.WORKSPACE_RSPC,
            nik_karyawan: null,
            nama_unit: 'Pusdata',
            code_prefix: 'PSD',
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      await queryInterface.sequelize.query(
        `SELECT setval(
          'seq_role_id',
          GREATEST(
            3,
            COALESCE(
              (SELECT MAX(substring(id_role FROM '^ROLE-([0-9]+)$')::bigint) FROM role WHERE id_role ~ '^ROLE-[0-9]+$'),
              0
            )
          ),
          true
        );`,
        { transaction }
      );
      await queryInterface.sequelize.query(
        `SELECT setval(
          'seq_unit_id',
          GREATEST(
            3,
            COALESCE(
              (SELECT MAX(substring(id_unit FROM '^UNIT-([0-9]+)$')::bigint) FROM unit WHERE id_unit ~ '^UNIT-[0-9]+$'),
              0
            )
          ),
          true
        );`,
        { transaction }
      );

      // 4. Users (Admin dialokasikan ke UNIT-001 IT - Not Null!)
      await queryInterface.bulkInsert(
        'users',
        [
          {
            id_nik: IDS.NIK_ADMIN,
            id_unit: IDS.UNIT_IT,
            id_role: IDS.ROLE_ADMIN,
            nama_karyawan: 'Administrator Sistem',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_KEPALA_IT,
            id_unit: IDS.UNIT_IT,
            id_role: IDS.ROLE_KEPALA_UNIT,
            nama_karyawan: 'Kepala Unit IT',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_STAFF_IT_1,
            id_unit: IDS.UNIT_IT,
            id_role: IDS.ROLE_STAFF,
            nama_karyawan: 'Raka Pratama',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_STAFF_IT_2,
            id_unit: IDS.UNIT_IT,
            id_role: IDS.ROLE_STAFF,
            nama_karyawan: 'Sinta Dewi',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_KEPALA_RM,
            id_unit: IDS.UNIT_RM,
            id_role: IDS.ROLE_KEPALA_UNIT,
            nama_karyawan: 'Kepala Unit Rekam Medis',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_STAFF_RM_1,
            id_unit: IDS.UNIT_RM,
            id_role: IDS.ROLE_STAFF,
            nama_karyawan: 'Budi Santoso',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
          {
            id_nik: IDS.NIK_KEPALA_PUSDATA,
            id_unit: IDS.UNIT_PUSDATA,
            id_role: IDS.ROLE_KEPALA_UNIT,
            nama_karyawan: 'Kepala Unit Pusdata',
            password: passwordHash,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // Update nik_karyawan (Kepala Unit) pada unit hanya jika masih null
      await queryInterface.bulkUpdate(
        'unit',
        { nik_karyawan: IDS.NIK_KEPALA_IT },
        { id_unit: IDS.UNIT_IT, nik_karyawan: null },
        { transaction }
      );
      await queryInterface.bulkUpdate(
        'unit',
        { nik_karyawan: IDS.NIK_KEPALA_RM },
        { id_unit: IDS.UNIT_RM, nik_karyawan: null },
        { transaction }
      );
      await queryInterface.bulkUpdate(
        'unit',
        { nik_karyawan: IDS.NIK_KEPALA_PUSDATA },
        { id_unit: IDS.UNIT_PUSDATA, nik_karyawan: null },
        { transaction }
      );

      // 5. Template Kegiatan
      await queryInterface.bulkInsert(
        'template_kegiatan',
        [
          {
            id: IDS.TPL_GLOBAL_DAILY,
            unit_id: null,
            name: 'Aktivitas Harian Standar',
            description: 'Template pelaporan kegiatan operasional harian standar rumah sakit',
            default_target: 'Menyelesaikan checklist pekerjaan operasional hari ini',
            default_duration_minutes: 60,
            frequency: 'DAILY',
            is_active: true,
            created_by: IDS.NIK_ADMIN,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.TPL_IT_BACKUP,
            unit_id: IDS.UNIT_IT,
            name: 'Pengecekan Server & Backup Rutin',
            description: 'Pengecekan status server SIMRS, database, storage, dan backup harian',
            default_target: 'Backup sukses terverifikasi dan kapasitas server terpantau aman',
            default_duration_minutes: 120,
            frequency: 'DAILY',
            is_active: true,
            created_by: IDS.NIK_KEPALA_IT,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.TPL_RM_VERIF,
            unit_id: IDS.UNIT_RM,
            name: 'Verifikasi Berkas Rekam Medis Rawat Inap',
            description: 'Pemeriksaan kelengkapan resume medis dan verifikasi KLPCM',
            default_target: 'Verifikasi minimal 25 berkas rekam medis harian',
            default_duration_minutes: 180,
            frequency: 'DAILY',
            is_active: true,
            created_by: IDS.NIK_KEPALA_RM,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 6. Project
      await queryInterface.bulkInsert(
        'project',
        [
          {
            id: IDS.PROJ_IT_TIMESHEET,
            unit_id: IDS.UNIT_IT,
            name: 'Pengembangan Sistem Timesheet & Project Management',
            code: 'PRJ-IT-TS-2026',
            description: 'Pembangunan aplikasi timesheet berbasis Express + React sesuai pedoman RS Permata Cirebon',
            project_type: 'PROJECT',
            status: 'ACTIVE',
            start_date: '2026-11-01',
            end_date: '2026-12-31',
            target_completion_percent: 100,
            current_progress_percent: 65,
            created_by: IDS.NIK_KEPALA_IT,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.PROJ_IT_ROUTINE,
            unit_id: IDS.UNIT_IT,
            name: 'Operasional Rutin & Layanan IT Helpdesk',
            code: 'PRJ-IT-ROUTINE-2026',
            description: 'Kelompok pekerjaan rutin, pemeliharaan infrastruktur, dan dukungan teknis harian',
            project_type: 'ROUTINE',
            status: 'ACTIVE',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            target_completion_percent: 100,
            current_progress_percent: 50,
            created_by: IDS.NIK_KEPALA_IT,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.PROJ_RM_AUDIT,
            unit_id: IDS.UNIT_RM,
            name: 'Digitalisasi & Audit Kelengkapan Rekam Medis',
            code: 'PRJ-RM-AUDIT-2026',
            description: 'Program peningkatan kelengkapan rekam medis dan penataan dokumen berkala',
            project_type: 'PROJECT',
            status: 'ACTIVE',
            start_date: '2026-10-15',
            end_date: '2026-12-15',
            target_completion_percent: 100,
            current_progress_percent: 40,
            created_by: IDS.NIK_KEPALA_RM,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 6b. Project Members
      await queryInterface.bulkInsert(
        'project_members',
        [
          {
            id: IDS.PMB_IT_TS_STAFF1,
            project_id: IDS.PROJ_IT_TIMESHEET,
            user_id: IDS.NIK_STAFF_IT_1,
            membership_role: 'CONTRIBUTOR',
            created_by: IDS.NIK_KEPALA_IT,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.PMB_IT_RT_STAFF2,
            project_id: IDS.PROJ_IT_ROUTINE,
            user_id: IDS.NIK_STAFF_IT_2,
            membership_role: 'CONTRIBUTOR',
            created_by: IDS.NIK_KEPALA_IT,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.PMB_RM_AD_STAFF1,
            project_id: IDS.PROJ_RM_AUDIT,
            user_id: IDS.NIK_STAFF_RM_1,
            membership_role: 'CONTRIBUTOR',
            created_by: IDS.NIK_KEPALA_RM,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 7. Task
      await queryInterface.bulkInsert(
        'task',
        [
          {
            id: IDS.TASK_IT_DASHBOARD,
            project_id: IDS.PROJ_IT_TIMESHEET,
            unit_id: IDS.UNIT_IT,
            id_prioritas: 'P-02',
            template_id: null,
            assignee_id: IDS.NIK_STAFF_IT_1,
            created_by: IDS.NIK_KEPALA_IT,
            title: 'Pembuatan Halaman Dashboard & API Rekapitulasi',
            description: 'Implementasi kartu KPI, summary progres task per unit, dan integrasi endpoint laporan',
            target: 'Dashboard utama selesai terhubung ke API backend dan visualisasi data akurat',
            result_summary: 'Endpoint selesai dan visual status kartu aktif',
            work_mode: 'PROJECT',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            progress_percent: 65,
            estimated_minutes: 720,
            actual_duration_minutes: 360,
            actual_minutes: 360,
            deadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
            approved_by: null,
            approved_at: null,
            approval_notes: null,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.TASK_IT_BACKUP,
            project_id: IDS.PROJ_IT_ROUTINE,
            unit_id: IDS.UNIT_IT,
            id_prioritas: 'P-01',
            template_id: IDS.TPL_IT_BACKUP,
            assignee_id: IDS.NIK_STAFF_IT_2,
            created_by: IDS.NIK_KEPALA_IT,
            title: 'Pengecekan Server, Storage SIMRS, dan Backup Rutin',
            description: 'Tugas harian verifikasi replikasi DB PostgreSQL dan snapshot storage mingguan',
            target: 'Backup sukses tanpa corrupt dan log integritas tersimpan',
            result_summary: 'Backup harian telah berhasil diverifikasi oleh kepala unit',
            work_mode: 'ROUTINE',
            priority: 'URGENT',
            status: 'APPROVED',
            progress_percent: 100,
            estimated_minutes: 180,
            actual_duration_minutes: 180,
            actual_minutes: 180,
            deadline: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
            approved_by: IDS.NIK_KEPALA_IT,
            approved_at: now,
            approval_notes: 'Pekerjaan telah diperiksa, hasil backup valid.',
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.TASK_RM_KLPCM,
            project_id: IDS.PROJ_RM_AUDIT,
            unit_id: IDS.UNIT_RM,
            id_prioritas: 'P-03',
            template_id: IDS.TPL_RM_VERIF,
            assignee_id: IDS.NIK_STAFF_RM_1,
            created_by: IDS.NIK_KEPALA_RM,
            title: 'Audit Kelengkapan Resume Medis Rawat Inap Periode Berjalan',
            description: 'Pemeriksaan berkas rawat inap untuk kelengkapan tanda tangan DPJP dan kode diagnosa',
            target: 'Minimal 30 berkas tersensus dan dicatat keterlambatan pengisiannya',
            result_summary: 'Sebagian resume medis masih menunggu kelengkapan dokter spesialis',
            work_mode: 'PROJECT',
            priority: 'MEDIUM',
            status: 'SUBMITTED',
            progress_percent: 80,
            estimated_minutes: 480,
            actual_duration_minutes: 360,
            actual_minutes: 360,
            deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
            approved_by: null,
            approved_at: null,
            approval_notes: null,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 8. Subtask
      await queryInterface.bulkInsert(
        'subtask',
        [
          {
            id: IDS.SUBTASK_1,
            task_id: IDS.TASK_IT_DASHBOARD,
            title: 'Desain skema agregasi data API dashboard per role',
            is_completed: true,
            sort_order: 1,
            created_by: IDS.NIK_KEPALA_IT,
            completed_by: IDS.NIK_STAFF_IT_1,
            completed_at: now,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.SUBTASK_2,
            task_id: IDS.TASK_IT_DASHBOARD,
            title: 'Implementasi widget filter tanggal dan unit kerja',
            is_completed: false,
            sort_order: 2,
            created_by: IDS.NIK_KEPALA_IT,
            completed_by: null,
            completed_at: null,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      const dateToday = now.toISOString().slice(0, 10);

      // 9. Worklog
      await queryInterface.bulkInsert(
        'worklog',
        [
          {
            id: IDS.WORKLOG_1,
            task_id: IDS.TASK_IT_DASHBOARD,
            user_id: IDS.NIK_STAFF_IT_1,
            unit_id: IDS.UNIT_IT,
            work_date: dateToday,
            duration_minutes: 240,
            description: 'Menyusun controller dashboard dan query agregasi data untuk Admin dan Kepala Unit',
            progress_percent: 65,
            obstacles: 'Perlu penyesuaian perhitungan rasio task melewati tenggat',
            next_reminder: 'Lanjutkan pengujian response payload dan integrasi UI frontend',
            approval_status: 'RECORDED',
            review_note: null,
            reviewed_by: null,
            reviewed_at: null,
            created_at: now,
            updated_at: now,
          },
          {
            id: IDS.WORKLOG_2,
            task_id: IDS.TASK_IT_BACKUP,
            user_id: IDS.NIK_STAFF_IT_2,
            unit_id: IDS.UNIT_IT,
            work_date: dateToday,
            duration_minutes: 180,
            description: 'Melakukan backup harian database SIMRS dan memverifikasi checksum arsip',
            progress_percent: 100,
            obstacles: null,
            next_reminder: 'Pastikan snapshot storage malam nanti berjalan otomatis',
            approval_status: 'APPROVED',
            review_note: 'Pekerjaan selesai tepat waktu dan terverifikasi.',
            reviewed_by: IDS.NIK_KEPALA_IT,
            reviewed_at: now,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 10. Task History
      await queryInterface.bulkInsert(
        'task_history',
        [
          {
            id: IDS.HIST_1,
            task_id: IDS.TASK_IT_DASHBOARD,
            worklog_id: IDS.WORKLOG_1,
            actor_id: IDS.NIK_STAFF_IT_1,
            activity_type: 'WORKLOG_LOGGED',
            description: 'Raka Pratama mencatat durasi 240 menit dan progres bertambah menjadi 65%',
            previous_status: 'IN_PROGRESS',
            new_status: 'IN_PROGRESS',
            previous_progress: 30,
            new_progress: 65,
            old_value: JSON.stringify({ progress_percent: 30 }),
            new_value: JSON.stringify({ progress_percent: 65, duration_minutes: 240 }),
            metadata: JSON.stringify({ source: 'seed' }),
            created_at: now,
          },
          {
            id: IDS.HIST_2,
            task_id: IDS.TASK_IT_BACKUP,
            worklog_id: IDS.WORKLOG_2,
            actor_id: IDS.NIK_KEPALA_IT,
            activity_type: 'STATUS_TRANSITION',
            description: 'Kepala Unit IT menyetujui tugas dan menandai status menjadi APPROVED',
            previous_status: 'SUBMITTED',
            new_status: 'APPROVED',
            previous_progress: 100,
            new_progress: 100,
            old_value: JSON.stringify({ status: 'SUBMITTED' }),
            new_value: JSON.stringify({ status: 'APPROVED' }),
            metadata: JSON.stringify({ source: 'seed' }),
            created_at: now,
          },
        ],
        insertOptions
      );

      // 11. Task Comment
      await queryInterface.bulkInsert(
        'task_comment',
        [
          {
            id: IDS.CMT_1,
            task_id: IDS.TASK_IT_DASHBOARD,
            user_id: IDS.NIK_KEPALA_IT,
            comment: 'Mohon pastikan filter berdasarkan tanggal dan status task dapat merespons di bawah 200ms.',
            is_revision_note: false,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 12. Notifications (Awal)
      await queryInterface.bulkInsert(
        'notifications',
        [
          {
            id_notification: IDS.NTF_1,
            id_nik: IDS.NIK_STAFF_IT_1,
            id_task: IDS.TASK_IT_DASHBOARD,
            title: 'Penugasan Tugas Baru',
            body: 'Anda telah ditugaskan pada tugas: Pembuatan Halaman Dashboard & API Rekapitulasi',
            type: 'TASK_ASSIGNED',
            is_read: false,
            created_at: now,
            updated_at: now,
          },
          {
            id_notification: IDS.NTF_2,
            id_nik: IDS.NIK_KEPALA_RM,
            id_task: IDS.TASK_RM_KLPCM,
            title: 'Tugas Memerlukan Review',
            body: 'Staff Budi Santoso telah mengirimkan tugas untuk direview: Audit Kelengkapan Resume Medis',
            type: 'TASK_SUBMITTED',
            is_read: false,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );

      // 13. System Settings
      await queryInterface.bulkInsert(
        'system_settings',
        [
          {
            key: 'work_hours_rule',
            value: JSON.stringify({
              standard_daily_minutes: 480,
              warn_over_minutes: 480,
              max_daily_minutes: 1440,
              allow_weekend_logging: true,
            }),
            description: 'Aturan validasi jam kerja harian sistem Timesheet RS Permata Cirebon',
            updated_by: IDS.NIK_ADMIN,
            created_at: now,
            updated_at: now,
          },
          {
            key: 'ui_theme_token',
            value: JSON.stringify({
              primary: '#6C3F99',
              secondary: '#A790C4',
              accent: '#C9C3DF',
              sidebar_dark: '#1E1E2F',
            }),
            description: 'Token acuan warna mockup antarmuka Timesheet RS Permata Cirebon',
            updated_by: IDS.NIK_ADMIN,
            created_at: now,
            updated_at: now,
          },
        ],
        insertOptions
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete('notifications', null, { transaction });
      await queryInterface.bulkDelete('system_settings', null, { transaction });
      await queryInterface.bulkDelete('task_comment', null, { transaction });
      await queryInterface.bulkDelete('task_history', null, { transaction });
      await queryInterface.bulkDelete('task_attachment', null, { transaction });
      await queryInterface.bulkDelete('daily_subtask_check', null, { transaction });
      await queryInterface.bulkDelete('worklog', null, { transaction });
      await queryInterface.bulkDelete('subtask', null, { transaction });
      await queryInterface.bulkDelete('task', null, { transaction });
      await queryInterface.bulkDelete('project_members', null, { transaction });
      await queryInterface.bulkDelete('project', null, { transaction });
      await queryInterface.bulkDelete('template_kegiatan', null, { transaction });
      await queryInterface.bulkDelete('activity_logs', null, { transaction });
      await queryInterface.bulkDelete('user_fcm_tokens', null, { transaction });
      await queryInterface.bulkDelete('user_sessions', null, { transaction });
      await queryInterface.bulkDelete('users', null, { transaction });
      await queryInterface.bulkDelete('unit', null, { transaction });
      await queryInterface.bulkDelete('role', null, { transaction });
      await queryInterface.bulkDelete('workspace', null, { transaction });
    });
  },
};
