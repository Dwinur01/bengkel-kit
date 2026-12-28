# BengkelKit — Sistem Inventaris Workshop

Sistem inventaris workshop untuk pengelolaan barang habis pakai, alat pinjaman, lokasi rak bertingkat, riwayat keluar-masuk yang permanen, peminjaman alat, scan QR, stock opname, dan laporan.

## Prasyarat

- **Node.js** >= 20
- **npm** >= 10 (workspaces)
- **MySQL** 8.x atau **MariaDB** 10.4+

## Setup

1. **Clone repositori & instal dependensi**

```bash
git clone https://github.com/Dwinur01/bengkel-kit.git
cd bengkel-kit
npm ci
```

2. **Konfigurasi environment**

Salin berkas `.env.example` di masing-masing workspace:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Isi `DATABASE_URL`, `TEST_DATABASE_URL` (nama database harus berakhiran `_test` dan berbeda dari `DATABASE_URL`), `JWT_ACCESS_SECRET` (minimal 32 karakter, bukan nilai placeholder di production), `ADMIN_EMAIL`, dan `ADMIN_INITIAL_PASSWORD` pada `apps/api/.env`. Atur `TRUST_PROXY` (`false` untuk lokal/tanpa proxy, atau jumlah hop integer di belakang reverse proxy).

> **Catatan Produksi (`SameSite=Strict`):** Cookie refresh token menggunakan atribut `SameSite=Strict` dan `Path=/api/v1/auth`. Di lingkungan produksi, aplikasi web dan API **harus berada di situs (site) yang sama** (misalnya melalui domain yang sama dengan reverse proxy `/api`), jika tidak browser tidak akan mengirim cookie refresh.

> **Catatan Build Produksi:** Bila menginstal dengan `npm ci --omit=dev`, jalankan `npm --workspace=apps/api run db:generate` pada tahap build (saat `devDependencies` tersedia) sebelum menyalin artefak ke lingkungan runtime.

3. **Generate Prisma Client, jalankan migrasi, dan seed**

```bash
npm --workspace=apps/api run db:generate
npm run db:migrate
npm run db:seed
```

4. **Jalankan aplikasi (API + Web bersamaan)**

```bash
npm run dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:3000/api/v1/health`
- Katalog komponen UI (development): `http://localhost:5173/_komponen`

## Master Data (Fase 1)

Setelah `npm run db:seed`, isi data contoh (±30 barang, hanya `NODE_ENV=development`, aman dijalankan berulang):

```bash
npm run db:seed:dummy
```

Endpoint baru di bawah `/api/v1`: `categories`, `units`, `projects`, `locations` (termasuk `/:id/qr`), dan `items`
(termasuk `/check-code`, `/:id/photo`, `/:id/qr`). Rinciannya ada di `docs/API.md`.

Foto barang disimpan di folder `UPLOAD_DIR` (bawaan `apps/api/uploads`, tidak masuk git) dan disajikan di `/uploads/...`.
Saat build produksi, jalankan `npx prisma generate` di `apps/api` bila instalasi memakai `--omit=dev`.

## Transaksi Stok (Fase 2)

Endpoint di bawah `/api/v1`: `transactions` (`/in`, `/out`, `/move`, `/:id/correct`, `/export`), `scan/resolve`, `users`
(daftar ringkas), dan `items/:id/history`. Rinciannya ada di `docs/API.md` bagian 7 dan 9.

Semua perubahan stok melewati `applyStockTransaction` (`apps/api/src/lib/stock.ts`). Setelah mencoba transaksi, cek
konsistensi stok dengan:

```bash
npm run db:reconcile
```

Perintah ini keluar dengan kode 1 bila stok tercatat tidak sama dengan jumlah seluruh transaksi.

**Kamera untuk Scan QR** hanya bisa dibuka lewat **HTTPS atau `localhost`**. Di laptop, `http://localhost:5173` cukup. Untuk mencoba
dari HP lewat Wi-Fi (`http://192.168.x.x:5173`) browser akan menolak kamera; gunakan HTTPS (mis. `mkcert` atau terowongan HTTPS)
atau pakai input kode manual di halaman Scan.

## Daftar Skrip Root

| Skrip | Keterangan |
|---|---|
| `npm run dev` | Menjalankan `apps/api` dan `apps/web` secara bersamaan |
| `npm run build` | Membangun `packages/shared`, `apps/api`, dan `apps/web` |
| `npm run lint` | Menjalankan ESLint di seluruh monorepo |
| `npm run format` | Memformat kode dengan Prettier |
| `npm run typecheck` | Menjalankan `tsc --noEmit` di semua workspace |
| `npm run test` | Menjalankan Vitest di `apps/api` dan `apps/web` |
| `npm run db:migrate` | Menjalankan migrasi Prisma (`prisma migrate deploy`) |
| `npm run db:seed` | Menjalankan seed database |

## Akun Demo (Hanya Development)

Saat `NODE_ENV=development`, `npm run db:seed` membuat akun berikut:

- **Admin:** sesuai `ADMIN_EMAIL` & `ADMIN_INITIAL_PASSWORD` di `apps/api/.env`
- **Petugas:** `petugas@bengkelkit.local` (username: `petugas`) / `Demo123!ChangeMe`
- **Anggota:** `anggota@bengkelkit.local` (username: `anggota`) / `Demo123!ChangeMe`

## Struktur Folder

```
bengkelkit/
├─ apps/
│  ├─ api/                 # Express + TypeScript + Prisma (MySQL 8)
│  │  ├─ prisma/           # schema.prisma, migrations/, seed.ts
│  │  └─ src/
│  │     ├─ lib/           # env, prisma, logger, errors
│  │     ├─ middleware/    # auth, requireRole, validate, errorHandler, rateLimit, requestId
│  │     └─ modules/       # auth, health (+ modul fase berikutnya)
│  └─ web/                 # React + Vite + TypeScript + Tailwind CSS
│     └─ src/
│        ├─ api/           # Klien API (auto-refresh 401) & endpoint auth
│        ├─ components/    # ui/ (komponen dasar), layout/ (AppLayout, RouteGuards)
│        ├─ hooks/         # useAuth, useTheme
│        ├─ pages/         # Login, Dashboard, ComingSoon, Menu, 403, 404, _komponen
│        └─ styles/        # CSS variables & Tailwind
├─ packages/
│  └─ shared/              # Tipe & skema Zod bersama
└─ docs/                   # PRD, SRS, DATABASE, API, DESIGN, ROADMAP, AGENTS
```
