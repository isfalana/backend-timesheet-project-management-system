const request = require('supertest');
const app = require('../src/app');
const { Project } = require('../src/models');

const API = '/api/v1';

const loginAs = async (idNik, password = 'Permata123!') => {
  const res = await request(app)
    .post(`${API}/auth/login`)
    .send({ id_nik: idNik, password });
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
  expect(res.body.data.user.password).toBeUndefined();
  expect(res.body.data.user.email).toBeUndefined();
  expect(res.body.data.user.role).toBeDefined();
  expect(Array.isArray(res.body.data.user.role.izin_akses)).toBe(true);
  return res.body.data;
};

describe('Timesheet Backend API Integration Tests', () => {
  let adminAuth;
  let kepalaItAuth;
  let staffIt1Auth;
  let kepalaRmAuth;
  let staffRm1Auth;

  beforeAll(async () => {
    adminAuth = await loginAs('100001');
    kepalaItAuth = await loginAs('100002');
    staffIt1Auth = await loginAs('100003');
    kepalaRmAuth = await loginAs('100005');
    staffRm1Auth = await loginAs('100006');
  });

  describe('Health & Auth Flows', () => {
    it('GET /health returns UP and database CONNECTED', async () => {
      const res = await request(app).get(`${API}/health`);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('UP');
      expect(res.body.data.database).toBe('CONNECTED');
    });

    it('supports login strictly by id_nik, refresh token rotation + reuse detection', async () => {
      const emailLogin = await request(app)
        .post(`${API}/auth/login`)
        .send({ id_nik: 'admin@rspermata.local', password: 'Permata123!' });
      expect(emailLogin.status).toBe(401);

      const badLogin = await request(app)
        .post(`${API}/auth/login`)
        .send({ id_nik: '100001', password: 'wrong-password' });
      expect(badLogin.status).toBe(401);

      const session = await loginAs('100004');
      expect(session.user.unit.id_unit).toBe('UNIT-001');
      expect(session.user.unit.nama_unit).toBe('Teknologi Informasi');

      const refresh1 = await request(app)
        .post(`${API}/auth/refresh`)
        .send({ refresh_token: session.refresh_token });
      expect(refresh1.status).toBe(200);
      expect(refresh1.body.data.refresh_token).not.toBe(session.refresh_token);

      const reuseAttempt = await request(app)
        .post(`${API}/auth/refresh`)
        .send({ refresh_token: session.refresh_token });
      expect(reuseAttempt.status).toBe(401);
      expect(reuseAttempt.body.error.code).toBe('TOKEN_REUSE_DETECTED');

      const afterReuse = await request(app)
        .post(`${API}/auth/refresh`)
        .send({ refresh_token: refresh1.body.data.refresh_token });
      expect(afterReuse.status).toBe(401);
    });

    it('allows authenticated user to read and update own profile (nama_karyawan)', async () => {
      const meRes = await request(app)
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.id_nik).toBe('100003');
      expect(meRes.body.data.unit.nama_unit).toBe('Teknologi Informasi');
      expect(meRes.body.data.role.nama_role).toBe('STAFF');

      const updRes = await request(app)
        .patch(`${API}/auth/me`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ nama_karyawan: 'Raka Pratama S.Kom' });
      expect(updRes.status).toBe(200);
      expect(updRes.body.data.nama_karyawan).toBe('Raka Pratama S.Kom');
    });
  });

  describe('Prefixed Auto-IDs (UNIT-xxx, ROLE-xxx), Manual id_nik, & RBAC Isolation', () => {
    it('filters legacy project types regardless of letter casing', async () => {
      const createRes = await request(app)
        .post(`${API}/projects`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({
          unit_id: 'UNIT-001',
          name: `Project Type Filter ${Date.now()}`,
          project_type: 'PROJECT',
        });
      expect(createRes.status).toBe(201);

      await Project.update(
        { project_type: 'project_based' },
        { where: { id: createRes.body.data.id } },
      );

      const listRes = await request(app)
        .get(`${API}/projects`)
        .query({ unit_id: 'UNIT-001', project_type: 'PROJECT', limit: 100 })
        .set('Authorization', `Bearer ${adminAuth.access_token}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data.some((project) => project.id === createRes.body.data.id)).toBe(true);
    });

    it('creates projects concurrently on the same unit with unique backend-generated codes', async () => {
      const unitId = 'UNIT-001';
      const requests = Array.from({ length: 5 }, (_, i) =>
        request(app)
          .post(`${API}/projects`)
          .set('Authorization', `Bearer ${adminAuth.access_token}`)
          .send({
            unit_id: unitId,
            name: `Concurrent Project ${Date.now()}-${i}`,
            project_type: 'PROJECT',
          })
      );

      const results = await Promise.all(requests);
      const codes = [];
      for (const res of results) {
        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.code).toMatch(/^PRJ-[A-Z0-9]+-\d+$/);
        expect(res.body.data.unit_id).toBe(unitId);
        codes.push(res.body.data.code);
      }

      expect(new Set(codes).size).toBe(codes.length);
    });

    it('creates projects concurrently on different units without cross-unit code collision for distinct prefixes', async () => {
      const [itRes, rmRes] = await Promise.all([
        request(app)
          .post(`${API}/projects`)
          .set('Authorization', `Bearer ${adminAuth.access_token}`)
          .send({
            unit_id: 'UNIT-001',
            name: `Concurrent IT ${Date.now()}`,
            project_type: 'PROJECT',
          }),
        request(app)
          .post(`${API}/projects`)
          .set('Authorization', `Bearer ${adminAuth.access_token}`)
          .send({
            unit_id: 'UNIT-002',
            name: `Concurrent RM ${Date.now()}`,
            project_type: 'PROJECT',
          }),
      ]);

      expect(itRes.status).toBe(201);
      expect(rmRes.status).toBe(201);
      expect(itRes.body.data.code).toMatch(/^PRJ-IT-\d+$/);
      expect(rmRes.body.data.code).toMatch(/^PRJ-[A-Z0-9]+-\d+$/);
      expect(itRes.body.data.code).not.toBe(rmRes.body.data.code);
    });

    it('auto-generates UNIT-004 and ROLE-004 sequences and supports manual id_nik', async () => {
      const unitRes = await request(app)
        .post(`${API}/units`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({ nama_unit: 'Farmasi Klinis' });
      expect(unitRes.status).toBe(201);
      expect(unitRes.body.data.id_unit).toBe('UNIT-004');
      expect(unitRes.body.data.nama_unit).toBe('Farmasi Klinis');

      const roleRes = await request(app)
        .post(`${API}/roles`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({
          nama_role: 'SUPERVISOR',
          izin_akses: ['dashboard:unit', 'report:unit_export'],
        });
      expect(roleRes.status).toBe(201);
      expect(roleRes.body.data.id_role).toBe('ROLE-004');
      expect(roleRes.body.data.izin_akses).toEqual(['dashboard:unit', 'report:unit_export']);

      const createUserRes = await request(app)
        .post(`${API}/users`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({
          id_nik: '900123',
          id_unit: 'UNIT-004',
          id_role: 'ROLE-003',
          nama_karyawan: 'Pegawai Baru',
          password: 'TempPassword123!',
        });
      expect(createUserRes.status).toBe(201);
      expect(createUserRes.body.data.id_nik).toBe('900123');
      expect(createUserRes.body.data.email).toBeUndefined();
      expect(createUserRes.body.data.unit.nama_unit).toBe('Farmasi Klinis');
      expect(createUserRes.body.data.role.nama_role).toBe('STAFF');

      const nikAuth = await loginAs('900123', 'TempPassword123!');
      expect(nikAuth.user.id_nik).toBe('900123');

      // Creating a user without id_unit must fail (id_unit is NOT NULL)
      const missingUnitRes = await request(app)
        .post(`${API}/users`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({
          id_nik: '900124',
          id_role: 'ROLE-001',
          nama_karyawan: 'Admin Tanpa Unit',
          password: 'TempPassword123!',
        });
      expect(missingUnitRes.status).toBe(400);

      // Duplicate manual id_nik must conflict
      const dupRes = await request(app)
        .post(`${API}/users`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({
          id_nik: '900123',
          id_unit: 'UNIT-004',
          id_role: 'ROLE-003',
          nama_karyawan: 'Duplikat NIK',
          password: 'TempPassword123!',
        });
      expect(dupRes.status).toBe(409);

      // Soft delete (is_active: false -> deleted_at) must immediately revoke token access
      const deactivateRes = await request(app)
        .patch(`${API}/users/900123`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({ is_active: false });
      expect(deactivateRes.status).toBe(200);
      expect(deactivateRes.body.data.deleted_at).not.toBeNull();

      const meBlocked = await request(app)
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${nikAuth.access_token}`);
      expect(meBlocked.status).toBe(403);
      expect(meBlocked.body.error.code).toBe('ACCOUNT_INACTIVE');
    });

    it('prevents Staff from accessing admin user management or creating projects', async () => {
      const usersRes = await request(app)
        .get(`${API}/users`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(usersRes.status).toBe(403);

      const createProjRes = await request(app)
        .post(`${API}/projects`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ name: 'Unauthorized Project', project_type: 'PROJECT' });
      expect(createProjRes.status).toBe(403);
    });

    it('prevents Kepala Unit from viewing or modifying another unit projects or tasks', async () => {
      const rmProjRes = await request(app)
        .get(`${API}/projects/PRJ2611300003`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(rmProjRes.status).toBe(403);

      const rmTaskRes = await request(app)
        .get(`${API}/tasks/TSK2611300003`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(rmTaskRes.status).toBe(403);
    });
  });

  describe('Core Domain: Project -> Persistent Task -> Cross-Day Worklog -> Approval & Revision', () => {
    let projectId;
    let taskId;
    let subtaskId;
    let secondSubtaskId;

    it('Kepala Unit creates a project and assigns a persistent task with subtasks', async () => {
      const projRes = await request(app)
        .post(`${API}/projects`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          name: 'Integrasi API SIMRS',
          code: 'IT-SIMRS-01',
          project_type: 'PROJECT',
          start_date: '2026-11-20',
          end_date: '2026-12-10',
          target_completion_percent: 100,
          current_progress_percent: 0,
        });
      expect(projRes.status).toBe(201);
      projectId = projRes.body.data.id;
      expect(projRes.body.data.code).toMatch(/^PRJ-IT-\d+$/);

      const addMemberRes = await request(app)
        .post(`${API}/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ user_id: staffIt1Auth.user.id_nik, membership_role: 'CONTRIBUTOR' });
      expect(addMemberRes.status).toBe(201);
      expect(addMemberRes.body.data.membership_role).toBe('CONTRIBUTOR');

      const taskRes = await request(app)
        .post(`${API}/tasks`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          project_id: projectId,
          assignee_id: staffIt1Auth.user.id_nik,
          title: 'Sinkronisasi Data Pasien Rawat Jalan',
          description: 'Memastikan mapping data pasien berjalan lintas hari agar integrasi SIMRS stabil dan dapat dipantau lintas unit.',
          target: '100% endpoint lolos uji',
          priority: 'HIGH',
          estimated_minutes: 600,
          start_date: '2026-11-25',
          deadline: '2026-12-05',
          subtasks: [{ title: 'Mapping skema JSON' }, { title: 'Uji validasi payload' }],
        });
      expect(taskRes.status).toBe(201);
      taskId = taskRes.body.data.id;
      expect(taskRes.body.data.status).toBe('DRAFT');
      expect(taskRes.body.data.subtasks).toHaveLength(2);
      subtaskId = taskRes.body.data.subtasks[0].id;
      secondSubtaskId = taskRes.body.data.subtasks[1].id;
    });

    it('Staff toggles subtask, logs cross-day worklogs on the same task, and triggers daily hour rules', async () => {
      const toggleRes = await request(app)
        .patch(`${API}/tasks/${taskId}/subtasks/${subtaskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(toggleRes.status).toBe(200);
      expect(toggleRes.body.data.is_completed).toBe(true);

      const taskAfterFirstSubtask = await request(app)
        .get(`${API}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(taskAfterFirstSubtask.body.data.progress_percent).toBe(50);
      expect(
        taskAfterFirstSubtask.body.data.progressHistories.some((entry) =>
          entry.note.includes('Subtask selesai')
        )
      ).toBe(true);

      const manualProgress = await request(app)
        .patch(`${API}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ progress_percent: 35 });
      expect(manualProgress.status).toBe(200);
      expect(manualProgress.body.data.progress_percent).toBe(35);

      const wl1 = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: taskId,
          work_date: '2026-11-25',
          duration_minutes: 240,
          description: 'Menyelesaikan mapping payload pasien rawat jalan termasuk validasi field wajib dan penyesuaian format tanggal.',
          progress_percent: 40,
          obstacles: 'Menunggu contoh response API lab',
          next_reminder: 'Lanjutkan testing error handling',
        });
      expect(wl1.status).toBe(201);
      expect(wl1.body.data.task.status).toBe('IN_PROGRESS');
      expect(wl1.body.data.task.actual_minutes).toBe(240);
      expect(wl1.body.data.progress_percent).toBe(40);
      expect(wl1.body.data.task.progress_percent).toBe(40);

      const wl2 = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: taskId,
          work_date: '2026-11-28',
          duration_minutes: 300,
          description: 'Implementasi handler dan retry sinkronisasi untuk menangani timeout BPJS serta memastikan data tetap konsisten.',
          progress_percent: 80,
        });
      expect(wl2.status).toBe(201);

      const wl3Warn = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: taskId,
          work_date: '2026-11-28',
          duration_minutes: 240,
          description: 'Lembur integrasi pengujian end-to-end untuk memastikan seluruh alur sinkronisasi berjalan sesuai skenario.',
          progress_percent: 95,
        });
      expect(wl3Warn.status).toBe(201);
      expect(wl3Warn.body.meta.daily_total_minutes).toBe(540);
      expect(wl3Warn.body.meta.warnings.length).toBeGreaterThan(0);
      expect(wl3Warn.body.data.progress_percent).toBe(95);

      const completeSecondSubtask = await request(app)
        .patch(`${API}/tasks/${taskId}/subtasks/${secondSubtaskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(completeSecondSubtask.status).toBe(200);
      const completedTask = await request(app)
        .get(`${API}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(completedTask.body.data.progress_percent).toBe(100);

      const reopenSecondSubtask = await request(app)
        .patch(`${API}/tasks/${taskId}/subtasks/${secondSubtaskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: false });
      expect(reopenSecondSubtask.status).toBe(200);
      const taskAfterUncheck = await request(app)
        .get(`${API}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(taskAfterUncheck.body.data.progress_percent).toBe(50);

      const completeSecondSubtaskAgain = await request(app)
        .patch(`${API}/tasks/${taskId}/subtasks/${secondSubtaskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(completeSecondSubtaskAgain.status).toBe(200);

      const wl4Exceed = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: taskId,
          work_date: '2026-11-28',
          duration_minutes: 1000,
          description: 'Pengujian batas durasi harian yang harus ditolak karena total durasi melebihi 24 jam dalam satu tanggal kerja.',
          progress_percent: 100,
        });
      expect(wl4Exceed.status).toBe(422);
      expect(wl4Exceed.body.error.code).toBe('DAILY_HOURS_EXCEEDED');

      const detailRes = await request(app)
        .get(`${API}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.actual_minutes).toBe(780);
      expect(detailRes.body.data.worklogs).toHaveLength(3);
      expect(detailRes.body.data.progressHistories.length).toBeGreaterThanOrEqual(4);
    });

    it('handles Submitted -> Approved -> Revision -> Resubmit -> Approved workflow', async () => {
      const submitRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          status: 'SUBMITTED',
          progress_percent: 100,
          result_summary: 'Seluruh endpoint sinkronisasi telah diuji',
        });
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.data.status).toBe('SUBMITTED');

      const selfApproveRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'APPROVED' });
      expect(selfApproveRes.status).toBe(403);

      const crossApproveRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${kepalaRmAuth.access_token}`)
        .send({ status: 'APPROVED' });
      expect(crossApproveRes.status).toBe(403);

      const approveRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ status: 'APPROVED', note: 'Bagus, siap deploy' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.status).toBe('APPROVED');
      expect(approveRes.body.data.approved_by).toBe(kepalaItAuth.user.id_nik);

      const revNoNote = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ status: 'REVISION' });
      expect(revNoNote.status).toBe(400);

      const revRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ status: 'REVISION', note: 'Tambahkan log error timeout BPJS' });
      expect(revRes.status).toBe(200);
      expect(revRes.body.data.status).toBe('REVISION');
      expect(revRes.body.data.revision_count).toBe(1);

      const revListRes = await request(app)
        .get(`${API}/tasks/revisions`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(revListRes.status).toBe(200);
      expect(revListRes.body.data.some((t) => t.id === taskId)).toBe(true);

      const resubmitRes = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'SUBMITTED', note: 'Log timeout BPJS sudah ditambahkan' });
      expect(resubmitRes.status).toBe(200);

      const finalApprove = await request(app)
        .patch(`${API}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ status: 'APPROVED', note: 'Revisi terverifikasi' });
      expect(finalApprove.status).toBe(200);
      expect(finalApprove.body.data.status).toBe('APPROVED');
    });
  });

  describe('Poin 6 - Submit guard untuk subtask incomplete', () => {
    let p6ProjectId;
    let p6TaskId;
    let p6SubA;
    let p6SubB;
    let p6TaskId2;
    let p6Sub2A;
    let p6Sub2B;

    it('menolak submit status saat ada subtask belum selesai, lalu menerima saat semua selesai', async () => {
      const projRes = await request(app)
        .post(`${API}/projects`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          name: 'P6 Guard Project',
          project_type: 'PROJECT',
          start_date: '2026-12-01',
          end_date: '2026-12-31',
          target_completion_percent: 100,
          current_progress_percent: 0,
        });
      expect(projRes.status).toBe(201);
      p6ProjectId = projRes.body.data.id;

      const addMemberRes = await request(app)
        .post(`${API}/projects/${p6ProjectId}/members`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ user_id: staffIt1Auth.user.id_nik, membership_role: 'CONTRIBUTOR' });
      expect(addMemberRes.status).toBe(201);

      const taskRes = await request(app)
        .post(`${API}/tasks`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          project_id: p6ProjectId,
          assignee_id: staffIt1Auth.user.id_nik,
          title: 'Task P6 Submit Guard',
          priority: 'MEDIUM',
          start_date: '2026-12-01',
          deadline: '2026-12-10',
          subtasks: [{ title: 'Subtask A' }, { title: 'Subtask B' }],
        });
      expect(taskRes.status).toBe(201);
      p6TaskId = taskRes.body.data.id;
      p6SubA = taskRes.body.data.subtasks[0].id;
      p6SubB = taskRes.body.data.subtasks[1].id;

      // Bawa task ke IN_PROGRESS dulu (flow normal)
      const inProgressRes = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'IN_PROGRESS' });
      expect(inProgressRes.status).toBe(200);

      // 1 incomplete (belum ada yang complete) -> submit ditolak
      const submitBlocked = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'SUBMITTED', note: 'coba submit' });
      expect(submitBlocked.status).toBe(400);
      expect(submitBlocked.body.error.message).toMatch(/Semua subtask harus selesai/);
      expect(submitBlocked.body.error.message).toMatch(/0\/2/);

      // Pastikan status tidak berubah
      const detailAfterBlocked = await request(app)
        .get(`${API}/tasks/${p6TaskId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(detailAfterBlocked.status).toBe(200);
      expect(detailAfterBlocked.body.data.status).toBe('IN_PROGRESS');

      // Selesaikan 1 saja -> masih ditolak
      const doneA = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/subtasks/${p6SubA}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(doneA.status).toBe(200);

      const submitBlocked2 = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'SUBMITTED' });
      expect(submitBlocked2.status).toBe(400);
      expect(submitBlocked2.body.error.message).toMatch(/1\/2/);

      // Selesaikan semua -> submit berhasil
      const doneB = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/subtasks/${p6SubB}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(doneB.status).toBe(200);

      const submitOk = await request(app)
        .patch(`${API}/tasks/${p6TaskId}/status`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ status: 'SUBMITTED', note: 'semua subtask selesai' });
      expect(submitOk.status).toBe(200);
      expect(submitOk.body.data.status).toBe('SUBMITTED');
    });

    it('menolak worklog mark_submitted saat subtask incomplete, lalu menerima saat semua complete', async () => {
      const taskRes = await request(app)
        .post(`${API}/tasks`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          project_id: p6ProjectId,
          assignee_id: staffIt1Auth.user.id_nik,
          title: 'Task P6 Mark Submitted Guard',
          priority: 'MEDIUM',
          start_date: '2026-12-01',
          deadline: '2026-12-10',
          subtasks: [{ title: 'Subtask 2A' }, { title: 'Subtask 2B' }],
        });
      expect(taskRes.status).toBe(201);
      p6TaskId2 = taskRes.body.data.id;
      p6Sub2A = taskRes.body.data.subtasks[0].id;
      p6Sub2B = taskRes.body.data.subtasks[1].id;

      // mark_submitted saat incomplete -> ditolak
      const wlBlocked = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: p6TaskId2,
          work_date: '2026-12-02',
          duration_minutes: 60,
          description: 'Mencoba kirim worklog sekaligus submit padahal subtask belum selesai semua, ini harus ditolak server.',
          progress_percent: 50,
          mark_submitted: true,
        });
      expect(wlBlocked.status).toBe(400);
      expect(wlBlocked.body.error.message).toMatch(/Semua subtask harus selesai/);
      expect(wlBlocked.body.error.message).toMatch(/0\/2/);

      // Pastikan task tidak berubah ke SUBMITTED dan worklog tidak tercatat (transaksi rollback)
      const detailAfter = await request(app)
        .get(`${API}/tasks/${p6TaskId2}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(detailAfter.status).toBe(200);
      expect(detailAfter.body.data.status).toBe('DRAFT');
      expect(detailAfter.body.data.worklogs || []).toHaveLength(0);

      // Complete semua subtask
      const done2A = await request(app)
        .patch(`${API}/tasks/${p6TaskId2}/subtasks/${p6Sub2A}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(done2A.status).toBe(200);
      const done2B = await request(app)
        .patch(`${API}/tasks/${p6TaskId2}/subtasks/${p6Sub2B}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ is_completed: true });
      expect(done2B.status).toBe(200);

      // mark_submitted saat complete -> berhasil (transisi DRAFT->SUBMITTED diizinkan)
      const wlOk = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: p6TaskId2,
          work_date: '2026-12-02',
          duration_minutes: 60,
          description: 'Semua subtask sudah selesai dan worklog ini dikirim bersama permintaan submit untuk review kepala unit.',
          progress_percent: 100,
          mark_submitted: true,
        });
      expect(wlOk.status).toBe(201);
      expect(wlOk.body.data.task_id).toBe(p6TaskId2);

      const detailAfterOk = await request(app)
        .get(`${API}/tasks/${p6TaskId2}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(detailAfterOk.status).toBe(200);
      expect(detailAfterOk.body.data.status).toBe('SUBMITTED');
    });
  });

  describe('Project Membership Access', () => {
    let memberProjectId;
    let contributorTaskId;

    it('Admin/Kepala Unit can manage project members and Staff non-member cannot see project', async () => {
      const projRes = await request(app)
        .post(`${API}/projects`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({
          name: 'Project Membership Test',
          project_type: 'PROJECT',
          start_date: '2026-12-01',
          end_date: '2026-12-31',
          target_completion_percent: 100,
          current_progress_percent: 0,
        });
      expect(projRes.status).toBe(201);
      memberProjectId = projRes.body.data.id;

      // Staff IT 1 belum jadi anggota => tidak boleh lihat detail/list.
      const listBefore = await request(app)
        .get(`${API}/projects`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(listBefore.status).toBe(200);
      expect(listBefore.body.data.find((p) => p.id === memberProjectId)).toBeUndefined();

      const detailBefore = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(detailBefore.status).toBe(403);

      // Tambah anggota CONTRIBUTOR (Staff IT 1)
      const addContributor = await request(app)
        .post(`${API}/projects/${memberProjectId}/members`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ user_id: staffIt1Auth.user.id_nik, membership_role: 'CONTRIBUTOR' });
      expect(addContributor.status).toBe(201);

      // Staff non-member lain di unit yang sama (Staff IT 2) tetap tidak dapat akses.
      const staffIt2Auth = await loginAs('100004');
      const detailOtherStaff = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`);
      expect(detailOtherStaff.status).toBe(403);

      // Staff dari unit lain tidak dapat akses meskipun dicoba langsung.
      const crossUnit = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffRm1Auth.access_token}`);
      expect(crossUnit.status).toBe(403);

      // Staff tidak boleh mengelola anggota.
      const staffManage = await request(app)
        .post(`${API}/projects/${memberProjectId}/members`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({ user_id: '100004', membership_role: 'VIEWER' });
      expect(staffManage.status).toBe(403);
    });

    it('CONTRIBUTOR can open project, see tasks, and create task; VIEWER can open but cannot create task', async () => {
      const contributorDetail = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(contributorDetail.status).toBe(200);
      expect(contributorDetail.body.data.my_membership.membership_role).toBe('CONTRIBUTOR');

      const createTaskRes = await request(app)
        .post(`${API}/tasks`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          project_id: memberProjectId,
          title: 'Task oleh contributor',
          priority: 'MEDIUM',
          status: 'DRAFT',
          estimated_minutes: 60,
        });
      expect(createTaskRes.status).toBe(201);
      contributorTaskId = createTaskRes.body.data.id;
      expect(createTaskRes.body.data.assignee_id).toBe(staffIt1Auth.user.id_nik);

      // List task by project_id menampilkan task project untuk anggota.
      const listByProject = await request(app)
        .get(`${API}/tasks?project_id=${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(listByProject.status).toBe(200);
      expect(listByProject.body.data.some((t) => t.id === contributorTaskId)).toBe(true);

      // Tambahkan Staff IT 2 sebagai VIEWER.
      const staffIt2Auth = await loginAs('100004');
      const addViewer = await request(app)
        .post(`${API}/projects/${memberProjectId}/members`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`)
        .send({ user_id: staffIt2Auth.user.id_nik, membership_role: 'VIEWER' });
      expect(addViewer.status).toBe(201);

      const viewerDetail = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`);
      expect(viewerDetail.status).toBe(200);

      const viewerListTasks = await request(app)
        .get(`${API}/tasks?project_id=${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`);
      expect(viewerListTasks.status).toBe(200);
      expect(viewerListTasks.body.data.some((t) => t.id === contributorTaskId)).toBe(true);

      const viewerCreateTask = await request(app)
        .post(`${API}/tasks`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`)
        .send({
          project_id: memberProjectId,
          title: 'Viewer tidak boleh buat task',
          priority: 'LOW',
          status: 'DRAFT',
          estimated_minutes: 30,
        });
      expect(viewerCreateTask.status).toBe(403);
    });

    it('Staff cannot update task owned by another staff; Admin/Kepala Unit can update member role', async () => {
      const staffIt2Auth = await loginAs('100004');
      const updateOthersTask = await request(app)
        .patch(`${API}/tasks/${contributorTaskId}`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`)
        .send({ title: 'Coba ubah task orang lain' });
      expect(updateOthersTask.status).toBe(403);

      const promoteViewer = await request(app)
        .patch(`${API}/projects/${memberProjectId}/members/${staffIt2Auth.user.id_nik}`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`)
        .send({ membership_role: 'CONTRIBUTOR' });
      expect(promoteViewer.status).toBe(200);
      expect(promoteViewer.body.data.membership_role).toBe('CONTRIBUTOR');

      const removeMember = await request(app)
        .delete(`${API}/projects/${memberProjectId}/members/${staffIt2Auth.user.id_nik}`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(removeMember.status).toBe(200);

      const detailAfterRemove = await request(app)
        .get(`${API}/projects/${memberProjectId}`)
        .set('Authorization', `Bearer ${staffIt2Auth.access_token}`);
      expect(detailAfterRemove.status).toBe(403);
    });
  });

  describe('Templates, Attachments, Dashboard & Reports', () => {
    it('creates a routine task from template and uploads/downloads an attachment', async () => {
      const tplTaskRes = await request(app)
        .post(`${API}/templates/TPL2611300002/create-task`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          project_id: 'PRJ2611300002',
          deadline: '2026-11-30',
        });
      expect(tplTaskRes.status).toBe(201);
      expect(tplTaskRes.body.data.work_mode).toBe('ROUTINE');
      const routineTaskId = tplTaskRes.body.data.id;

      const routineWorklog = await request(app)
        .post(`${API}/worklogs`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .send({
          task_id: routineTaskId,
          work_date: '2026-11-30',
          duration_minutes: 30,
          description: 'Mencatat pemeriksaan aktivitas rutin harian untuk memastikan checklist operasional terdokumentasi dengan lengkap.',
          progress_percent: 0,
        });
      expect(routineWorklog.status).toBe(201);

      const uploadRes = await request(app)
        .post(`${API}/tasks/${routineTaskId}/attachments`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .field('worklog_id', routineWorklog.body.data.id)
        .attach('file', Buffer.from('Bukti backup OK'), {
          filename: 'backup-log.txt',
          contentType: 'text/plain',
        });
      expect(uploadRes.status).toBe(201);
      expect(uploadRes.body.data.worklog_id).toBe(routineWorklog.body.data.id);
      const attachmentId = uploadRes.body.data.id;

      const badUpload = await request(app)
        .post(`${API}/tasks/${routineTaskId}/attachments`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`)
        .attach('file', Buffer.from('MZ'), {
          filename: 'malware.exe',
          contentType: 'application/octet-stream',
        });
      expect(badUpload.status).toBe(400);

      const downloadRes = await request(app)
        .get(`${API}/tasks/${routineTaskId}/attachments/${attachmentId}/download`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(downloadRes.status).toBe(200);

      const crossDownload = await request(app)
        .get(`${API}/tasks/${routineTaskId}/attachments/${attachmentId}/download`)
        .set('Authorization', `Bearer ${kepalaRmAuth.access_token}`);
      expect(crossDownload.status).toBe(403);
    });

    it('returns role-scoped Dashboard, Worklog Completeness, and CSV Export', async () => {
      const adminDash = await request(app)
        .get(`${API}/dashboard/summary?date=2026-11-28`)
        .set('Authorization', `Bearer ${adminAuth.access_token}`);
      expect(adminDash.status).toBe(200);
      expect(adminDash.body.data.totals.active_units).toBeGreaterThanOrEqual(3);
      expect(Array.isArray(adminDash.body.data.missing_worklog_users)).toBe(true);

      const staffDash = await request(app)
        .get(`${API}/dashboard/summary?date=2026-11-28`)
        .set('Authorization', `Bearer ${staffRm1Auth.access_token}`);
      expect(staffDash.status).toBe(200);
      expect(staffDash.body.data.scope.user_id).toBe(staffRm1Auth.user.id_nik);
      expect(staffDash.body.data.missing_worklog_users).toHaveLength(0);

      const compRes = await request(app)
        .get(`${API}/reports/worklog-completeness?start_date=2026-11-25&end_date=2026-11-28`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(compRes.status).toBe(200);
      expect(compRes.body.data.items.every((u) => u.unit.id_unit === kepalaItAuth.user.id_unit)).toBe(true);

      const csvRes = await request(app)
        .get(`${API}/reports/export?type=worklogs&format=csv&start_date=2026-11-25&end_date=2026-11-28`)
        .set('Authorization', `Bearer ${kepalaItAuth.access_token}`);
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['content-type']).toContain('text/csv');
      expect(csvRes.text).toContain('NIK');
      expect(csvRes.text).toContain('Durasi (Menit)');
    });
  });

  describe('Prioritas & Notifications', () => {
    it('GET /prioritas returns active priority master data (P-01 to P-04)', async () => {
      const res = await request(app)
        .get(`${API}/prioritas`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(4);
      expect(res.body.data[0].id_prioritas).toBe('P-01');
      expect(res.body.data[0].nama_prioritas).toBe('Kritis');
    });

    it('GET /notifications and mark as read works for user', async () => {
      const notifRes = await request(app)
        .get(`${API}/notifications`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(notifRes.status).toBe(200);
      expect(notifRes.body.success).toBe(true);
      expect(Array.isArray(notifRes.body.data)).toBe(true);
      expect(typeof notifRes.body.meta?.unread_count).toBe('number');
      // Poin 7: Kepala Unit menugaskan task ke staffIt1 pada describe sebelumnya.
      expect(
        notifRes.body.data.some(
          (n) => n.id_nik === staffIt1Auth.user.id_nik && n.type === 'TASK_ASSIGNED' && n.id_task
        )
      ).toBe(true);

      const readAllRes = await request(app)
        .patch(`${API}/notifications/read-all`)
        .set('Authorization', `Bearer ${staffIt1Auth.access_token}`);
      expect(readAllRes.status).toBe(200);
      expect(readAllRes.body.success).toBe(true);
    });
  });
});

