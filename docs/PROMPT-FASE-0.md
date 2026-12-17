# PROMPT — Fase 0: Fondasi Proyek BengkelKit

> Salin seluruh isi di bawah garis ini ke Antigravity. Pastikan folder `docs/` (PRD, SRS, DESIGN, DATABASE, API, ROADMAP, AGENTS) dan folder hasil Stitch sudah ada di repo.

---

Kamu adalah senior full-stack engineer. Kita membangun **BengkelKit**, sistem inventaris workshop. Semua spesifikasi ada di folder `docs/`.

## 0. Baca dulu (wajib, sebelum menulis kode)

1. `docs/AGENTS.md` — aturan wajib dan cara kerja. **Patuhi seluruhnya.**
2. `docs/ROADMAP.md` bagian "Fase 0 — Fondasi"
3. `docs/DATABASE.md` (skema Prisma, trigger, aturan integritas)
4. `docs/API.md` bagian 1 (Konvensi) dan bagian 2 (Autentikasi), serta bagian 15 (matriks izin)
5. `docs/DESIGN.md` bagian 2 (token), 3 (navigasi), 4 (komponen), 6 (state)
6. `docs/SRS.md` bagian 2.2 (peran) dan 3.1 (AUTH-01…AUTH-08), 5.2 (keamanan)

Folder Stitch hanya acuan tampilan. **Jangan menyalin HTML statis atau Tailwind CDN-nya.**

## 1. Cakupan

Kerjakan **hanya Fase 0**. Jangan membuat fitur Fase 1 dan seterusnya (barang, lokasi, transaksi, dll.). Jika ada godaan menambah sesuatu di luar daftar ini, catat di `docs/IDEAS.md`.

## 2. Mulai dengan rencana

Sebelum menulis kode, tulis rencana singkat: struktur folder, urutan langkah, dan asumsi. Lalu kerjakan sesuai urutan di bawah. Jika ada pertentangan antar dokumen atau hal yang ambigu, **hentikan dan tanya saya**, jangan menebak.

## 3. Tugas

### 3.1 Repo dan tooling
- Monorepo dengan **npm workspaces**: `apps/api`, `apps/web`, `packages/shared` (tipe dan skema Zod bersama, opsional tapi disarankan).
- TypeScript `strict: true` di semua paket.
- ESLint + Prettier, konfigurasi bersama di root.
- Skrip root: `dev` (api dan web bersamaan), `build`, `lint`, `typecheck`, `test`, `db:migrate`, `db:seed`.
- `.env.example` untuk api dan web (gunakan variabel dari `docs/ROADMAP.md` bagian 9). Jangan commit `.env`. Buat `.gitignore`.

### 3.2 Backend (`apps/api`)
- Express + TypeScript dengan struktur modul sesuai `docs/AGENTS.md` bagian 4 (`routes → controller → service`).
- Validasi environment saat start dengan Zod (gagal cepat jika ada yang kurang).
- Middleware: `helmet`, `cors` (asal dari `APP_URL`), `cookie-parser`, pembatas ukuran body, logger terstruktur (pino), `requestId`.
- **Penanganan galat terpusat** dengan format persis seperti `docs/API.md` bagian 1: `{ error: { code, message, details } }`, kelas galat aplikasi (`AppError`) dengan `code` dan status HTTP.
- Middleware `validate(schema)` memakai Zod, galat validasi → 422 `VALIDATION_ERROR`.
- Middleware `authenticate` (verifikasi JWT access token) dan `requireRole(...roles)`.
- Endpoint `GET /api/v1/health` (cek koneksi database).
- Pembatas laju: umum (longgar) dan khusus login (ketat).

### 3.3 Database (Prisma + MySQL)
- Salin skema Prisma dari `docs/DATABASE.md` bagian 3 **apa adanya** ke `apps/api/prisma/schema.prisma`. Jika menemukan kesalahan sintaks atau relasi, perbaiki **minimal**, lalu laporkan di ringkasan akhir apa yang diubah dan mengapa.
- Buat migrasi awal.
- Buat migrasi SQL kedua (`--create-only`, lalu edit) berisi:
  - 4 trigger pemblokir `UPDATE`/`DELETE` pada `Transaction` dan `TransactionLine` (`DATABASE.md` 4.1)
  - `CHECK (quantity >= 0)` pada `StockLevel` (`DATABASE.md` 4.2)
- Seed (`prisma/seed.ts`):
  - Admin dari `ADMIN_EMAIL` dan `ADMIN_INITIAL_PASSWORD`
  - Kategori (ELK, MEK, ALT, BHP, K3), satuan, dan lokasi contoh (`DATABASE.md` bagian 6)
  - **Hanya jika `NODE_ENV=development`**: tambah pengguna demo Petugas dan Anggota
  - Seed harus idempoten (aman dijalankan berulang)

### 3.4 Autentikasi (sesuai `docs/API.md` bagian 2)
Implementasikan: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`.
- Password di-hash dengan **argon2** (atau bcrypt jika argon2 bermasalah di lingkungan ini; jelaskan alasannya).
- Access token JWT ±15 menit. Refresh token acak, disimpan sebagai **hash** di tabel `RefreshToken`, dikirim lewat cookie `httpOnly`, `Secure` (di produksi), `SameSite=Strict`. Lakukan **rotasi**: setiap refresh mencabut token lama.
- Login menerima `identifier` (email atau username). Pesan gagal **tidak membocorkan** mana yang salah (AUTH-02). Pengguna nonaktif ditolak (AUTH-08).
- Catat `lastLoginAt` dan buat `AuditLog` untuk `LOGIN` dan `LOGOUT`.
- Jangan pernah menulis password atau token ke log.

### 3.5 Frontend (`apps/web`)
- Vite + React + TypeScript + Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Lucide.
- Terapkan **token desain** dari `docs/DESIGN.md` bagian 2 di `tailwind.config.ts` dan CSS variable. Muat font **Plus Jakarta Sans** dan **JetBrains Mono**. Dilarang menulis warna heksadesimal langsung di komponen.
- **Mode terang/gelap/ikut sistem** dengan strategi `class`, pilihan tersimpan; sinkronkan ke `PATCH /auth/me` bila sudah login.
- Klien API: menyisipkan access token, **refresh otomatis** saat 401 (sekali), dan keluar bila refresh gagal.
- State login lewat konteks Auth; **rute terlindungi** dan **rute per peran**.
- **Layout global** sesuai `DESIGN.md` bagian 3:
  - ≥1024 px: sidebar kiri yang bisa diciutkan
  - 640–1023 px: sidebar ikon saja
  - <640 px: **bottom nav** 5 item (Beranda, Barang, Scan di tengah sebagai tombol bulat, Riwayat, Menu) + halaman Menu untuk item lainnya
  - Bar atas: kolom pencarian (belum berfungsi, cukup tampilan), tombol Scan, lonceng notifikasi (statis, tanpa data), toggle tema, menu profil (Keluar)
  - Menu disembunyikan menurut peran (matriks `SRS.md` 2.2)
- Halaman:
  - **Login** (dua kolom di desktop, satu kolom di mobile; loading di tombol; pesan galat jelas; tautan "Lupa password" hanya tampilan)
  - **Dashboard** sementara: sapaan, nama dan peran pengguna, dan kartu placeholder
  - **Halaman placeholder "Segera hadir"** untuk setiap menu lain (Barang, Masuk, Keluar, Peminjaman, Lokasi, Riwayat, Opname, Laporan, Pengguna, Pengaturan, Notifikasi, Profil, Scan)
  - **403 (Akses ditolak)** dan **404**
- Komponen dasar (`components/ui`) dengan semua varian/state dari `DESIGN.md` bagian 4: Button, Input, Select, Badge (StatusBadge), Card, Modal, ConfirmDialog, Toast, Skeleton, EmptyState. Buat halaman internal `/_komponen` (hanya development) yang memajang semuanya dalam mode terang dan gelap.
- Semua teks antarmuka **Bahasa Indonesia**.
- Responsif di 360, 640, 1024, 1280 px tanpa scroll horizontal. Area sentuh ≥ 44×44 px.
- Aksesibilitas: fokus terlihat, navigasi papan ketik, `aria-label` pada tombol ikon, kontras AA.

### 3.6 Pengujian (wajib)
Backend (Vitest + Supertest, database uji terpisah):
- Login berhasil dan gagal (pesan tidak membocorkan), pengguna nonaktif ditolak
- Rotasi refresh token (token lama tidak bisa dipakai lagi), logout mencabut token
- `requireRole`: endpoint khusus Admin menolak Petugas/Anggota dengan 403
- Format galat sesuai kontrak
- **Uji trigger:** menyisipkan satu `Transaction` + `TransactionLine` lewat Prisma, lalu memastikan `UPDATE` dan `DELETE` pada keduanya **gagal**
- **Uji CHECK:** menyisipkan `StockLevel` dengan `quantity` negatif **gagal**

Frontend: uji komponen untuk guard rute per peran dan alur login (Vitest + Testing Library).

### 3.7 Dokumentasi
`README.md` di root: prasyarat, cara setup (instal, `.env`, migrasi, seed), cara menjalankan, daftar skrip, akun demo (hanya development), dan struktur folder.

## 4. Di luar cakupan (jangan dikerjakan)
CRUD barang/lokasi/kategori, transaksi, scan kamera sungguhan, notifikasi sungguhan, dashboard berisi data, laporan, opname, unggah file, ekspor. Semuanya fase berikutnya.

## 5. Kriteria selesai
- [ ] `npm install`, `db:migrate`, `db:seed`, lalu `npm run dev` berjalan tanpa galat di mesin bersih mengikuti README
- [ ] Bisa login sebagai Admin, Petugas, dan Anggota; menu yang tampil sesuai peran; akses langsung ke rute terlarang menampilkan 403
- [ ] Sesi bertahan lewat refresh otomatis; logout benar-benar mencabut sesi
- [ ] Layout tampil baik di 360 px dan 1280 px, mode terang dan gelap konsisten
- [ ] Semua uji lulus, termasuk uji trigger dan CHECK
- [ ] `lint` dan `typecheck` bersih
- [ ] Tidak ada rahasia, password, atau token di repo maupun log
- [ ] Tidak ada fitur di luar cakupan yang ikut dibuat

## 6. Laporan akhir (format)
Setelah selesai, berikan:
1. **Ringkasan**: apa yang selesai, apa yang belum
2. **Perubahan terhadap dokumen/skema** (jika ada) beserta alasannya
3. **Asumsi** yang kamu ambil
4. **Cara menjalankan dan mencoba** (perintah persis)
5. **Hal yang perlu keputusan saya** sebelum Fase 1
6. **Masalah yang ditemukan** (termasuk yang belum terselesaikan)
