# Backend Timesheet Management System — RS Permata Cirebon

REST API Backend untuk **Timesheet Management System** Rumah Sakit Permata Cirebon, dibangun menggunakan **Node.js + Express.js + PostgreSQL + Sequelize + Zod + JWT**.

## Fitur Utama & Aturan Domain

1. **Hierarki Organisasi & Kerja**
   - `Workspace -> Unit -> Project -> Task -> Worklog -> ProgressHistory`
   - Mendukung dua pola kerja: **Project** (lintas hari) dan **Routine** (aktivitas rutin harian, dapat dibuat dari **Activity Template**).
   - **Task persisten lintas hari**: pekerjaan yang belum selesai tidak perlu membuat task duplikat di hari berikutnya; cukup tambahkan `Worklog` harian pada task yang sama.
   - **Progress History**: setiap perubahan status atau persentase progres tercatat sebagai snapshot historis bersama aktor dan timestamp.
   - **Progres dari Subtask**: jika task memiliki subtask, progres dihitung dari jumlah subtask selesai dan setiap centang/batal centang dicatat di riwayat progres; task tanpa subtask tetap mendukung progres manual.
   - **Catatan Kendala & Lampiran Opsional**: mendukung catatan kendala/pengingat (`obstacles`, `next_reminder`, `comments`) serta unggah lampiran bukti pada task atau worklog tertentu (`JPG, PNG, WEBP, PDF, TXT, CSV, DOCX, XLSX` maks 5 MB).

2. **Role-Based Access Control (RBAC) & Unit Scoping**
   - `ADMIN`: Akses penuh global (Workspace, Unit, User, Template global/unit, Project, Task, Approval, Dashboard global, Report & Export CSV global, System Settings, Audit Log).
   - `KEPALA_UNIT`: Terbatas pada `unit_id` miliknya (Dashboard unit, Manajemen Project & Task unit, Template unit, Team Timesheet, Approval & Review, Report & Export CSV unit).
   - `STAFF`: Terbatas pada unit dan tugas miliknya sendiri (Dashboard pribadi, My Tasks/Projects, Revision Tasks, Subtask, My Worklog, Catatan/Kendala, Profile).

3. **Alur Persetujuan (Approval & Revision Workflow)**
   - Alur status Task: `DRAFT -> IN_PROGRESS -> SUBMITTED -> APPROVED`
   - **Revisi Dinamis**: Kepala Unit/Admin dapat mengembalikan status `SUBMITTED` maupun `APPROVED` menjadi `REVISION` (dengan catatan wajib). Task berstatus `REVISION` langsung tampil pada endpoint `/api/v1/tasks/revisions` untuk ditindaklanjuti Staff dan dikirim ulang ke `SUBMITTED`.

4. **Validasi Jam Kerja Harian**
   - Dikonfigurasi di `system_settings` (`work_hours_policy`), default:
     - Standar harian (`standard_daily_minutes` / `warn_over_minutes`): `480` menit (8 jam) -> mengembalikan peringatan di `meta.warnings` jika terlampaui.
     - Batas maksimal harian (`max_daily_minutes`): `1440` menit (24 jam) -> ditolak dengan HTTP `422 DAILY_HOURS_EXCEEDED` jika akumulasi worklog pada tanggal tersebut melebihi batas.
     - Tanggal worklog masa depan diblokir sesuai `allow_future_worklog_days` (`0`).

## Struktur Direktori

```
backend-timesheet/
├── docker-compose.yml        # PostgreSQL 15 container (host port 5433)
├── package.json
├── .env.example
├── .sequelizerc
├── uploads/                  # Penyimpanan lampiran lokal
├── src/
│   ├── app.js                # Konfigurasi Express & middleware global
│   ├── server.js             # Bootstrap server & graceful shutdown
│   ├── config/               # env.js (Zod), database.js, sequelize.js
│   ├── constants/            # roles.js, statuses.js
│   ├── db/
│   │   ├── migrations/       # Migrasi tabel PostgreSQL
│   │   └── seeders/          # Data awal RS Permata Cirebon
│   ├── models/               # Model Sequelize & relasi
│   ├── middleware/           # auth, authorize, validate, rateLimit, upload, errorHandler
│   ├── validators/           # Skema validasi Zod per modul
│   ├── services/             # Aturan bisnis & transaksi database
│   ├── controllers/          # Handler HTTP
│   ├── routes/               # Routing /api/v1
│   └── utils/                # ApiError, response, pagination, date, csv
└── tests/
    ├── setup.js
    └── api.integration.test.js
```

## Menjalankan dengan Docker (Direkomendasikan — Port 3001)

Stack lengkap (`timesheet_postgres` di port `5433` + `timesheet_backend` di port `3001`) dapat dijalankan langsung lewat Docker Compose:

```bash
cp .env.example .env
docker compose up -d --build
```

Container `timesheet_backend` otomatis menunggu PostgreSQL sehat lalu menjalankan migrasi (`AUTO_MIGRATE=true`). Untuk mengisi data awal (seed) melalui container saat database masih kosong:

```bash
docker compose exec backend npm run db:seed
```

Cek status container dan health endpoint:

```bash
docker compose ps
curl http://localhost:3001/api/v1/health
```

## Menjalankan Secara Lokal (Tanpa Container Backend)

### 1. Siapkan Environment
```bash
cp .env.example .env
npm install
```

> Catatan: Port default server adalah `3001` dan PostgreSQL Docker dipetakan ke port `5433` agar tidak bentrok dengan service lain pada port `3000`/`5432`.

### 2. Jalankan PostgreSQL saja dengan Docker Compose
```bash
docker compose up -d postgres
```

### 3. Jalankan Migrasi & Seed Data Awal
```bash
npm run db:migrate
npm run db:seed
```

### 4. Jalankan Server
```bash
# Development (hot-reload)
npm run dev

# Production
npm start
```

Health check: `GET http://localhost:3001/api/v1/health`

## Akun Seed Awal

Semua akun seed menggunakan kata sandi default: `Permata123!` (login menggunakan `id_nik`)

| id_nik | Role (`id_role`) | Unit (`id_unit`) | Nama Karyawan |
|---|---|---|---|
| `100001` | `ADMIN` (`ROLE-001`) | `UNIT-001` (Teknologi Informasi, akses global) | Administrator Sistem |
| `100002` | `KEPALA_UNIT` (`ROLE-002`) | `UNIT-001` (Teknologi Informasi) | Kepala Unit IT |
| `100003` | `STAFF` (`ROLE-003`) | `UNIT-001` (Teknologi Informasi) | Raka Pratama |
| `100004` | `STAFF` (`ROLE-003`) | `UNIT-001` (Teknologi Informasi) | Sinta Dewi |
| `100005` | `KEPALA_UNIT` (`ROLE-002`) | `UNIT-002` (Rekam Medis) | Kepala Unit Rekam Medis |
| `100006` | `STAFF` (`ROLE-003`) | `UNIT-002` (Rekam Medis) | Budi Santoso |
| `100007` | `KEPALA_UNIT` (`ROLE-002`) | `UNIT-003` (Pusdata) | Kepala Unit Pusdata |

## Ringkasan Endpoint API (`/api/v1`)

- **Auth & Profile**:
  - `POST /auth/login` (menggunakan `id_nik` dan `password`)
  - `POST /auth/refresh`
  - `POST /auth/logout`
  - `POST /auth/logout-all`
  - `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`
- **Organisasi (Workspace, Role, Unit, Karyawan)**:
  - `GET/POST/PATCH /workspaces`
  - `GET/POST/PATCH/DELETE /roles` (`id_role` auto-increment `ROLE-001`, `izin_akses` JSONB array, soft delete)
  - `GET/POST/PATCH /units` (`id_unit` auto-increment `UNIT-001`, `nik_karyawan` kepala unit), `PATCH /units/:id/head`, `POST /units/:id/members`
  - `GET/POST/PATCH /users` (`id_nik` manual input, `id_unit`, `id_role`, soft delete `deleted_at`), `POST /users/:id/reset-password`, `GET /users/:id/activity`
- **Template Aktivitas Rutin**:
  - `GET/POST/PATCH/DELETE /templates`
  - `POST /templates/:id/create-task`
- **Project & Task**:
  - `GET/POST/PATCH/DELETE /projects`
  - `GET/POST/PATCH/DELETE /tasks`
  - `GET /tasks/revisions`
  - `PATCH /tasks/:id/status`
  - `GET /tasks/:id/progress-history`
  - `POST/PATCH/DELETE /tasks/:id/subtasks`
  - `POST /tasks/:id/comments`
  - `POST/GET/DELETE /tasks/:id/attachments`
- **Worklog Harian**:
  - `GET/POST/PATCH/DELETE /worklogs`
  - `PATCH /worklogs/:id/review`
- **Dashboard, Laporan & Settings**:
  - `GET /dashboard/summary`
  - `GET /reports/tasks`
  - `GET /reports/worklogs`
  - `GET /reports/worklog-completeness`
  - `GET /reports/export?type=tasks|worklogs|completeness&format=csv`
  - `GET /settings`, `PATCH /settings/work-hours-policy`, `PATCH /settings/role-permissions`

## Pengujian & Linting

Buat database test sekali jika belum ada:
```bash
docker exec timesheet_postgres createdb -U timesheet_user timesheet_test_db
```

Lalu jalankan test integrasi dan linter:
```bash
npm test
npm run lint
```
