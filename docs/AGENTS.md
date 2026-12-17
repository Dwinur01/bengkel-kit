# AGENTS.md — Panduan untuk AI Coding Agent (BengkelKit)

Dokumen ini dibaca **pertama** oleh agent (Antigravity, Claude Code, atau sejenisnya) sebelum menulis kode apa pun.

## 1. Misi

Bangun **BengkelKit**, sistem inventaris workshop: barang berkode, lokasi bertingkat, riwayat keluar-masuk yang permanen, peminjaman alat, scan QR, stock opname, dan laporan.

## 2. Urutan Membaca Dokumen

1. `PRD.md`: apa dan mengapa
2. `SRS.md`: kebutuhan (ID seperti `OUT-03`) dan aturan bisnis (`BR-01…`)
3. `DATABASE.md`: skema Prisma, trigger, aturan integritas
4. `API.md`: kontrak endpoint
5. `DESIGN.md`: token, komponen, peta layar
6. `ROADMAP.md`: urutan fase dan kriteria selesai

Referensi visual: folder hasil Stitch `stitch_workshop_inventory_management_system/` (HTML per layar). **Hanya sebagai acuan tampilan**; jangan menyalin HTML statis atau Tailwind CDN-nya.

## 3. Tumpukan Teknologi (jangan diganti tanpa izin)

- Frontend: React + Vite + TypeScript + Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Lucide, Recharts
- Backend: Node.js + Express + TypeScript, Zod, JWT
- Database: MySQL 8 + Prisma
- Uji: Vitest, Supertest, Playwright

## 4. Struktur Repo

```
bengkelkit/
├─ apps/
│  ├─ api/
│  │  ├─ prisma/ (schema.prisma, migrations/, seed.ts)
│  │  └─ src/
│  │     ├─ modules/ (auth, users, items, locations, transactions, loans, opnames, reports, notifications, labels, settings)
│  │     │   └─ <modul>/ (routes.ts, controller.ts, service.ts, schema.ts, *.test.ts)
│  │     ├─ middleware/ (auth, requireRole, validate, errorHandler, rateLimit)
│  │     ├─ jobs/ (cron: overdue, low-stock, reconcile)
│  │     └─ lib/ (prisma, logger, errors, stock)
│  └─ web/
│     └─ src/
│        ├─ components/ (ui/, layout/, domain/)
│        ├─ pages/
│        ├─ hooks/
│        ├─ api/ (klien + hook query per modul)
│        ├─ types/
│        └─ styles/
├─ packages/shared/ (tipe & skema Zod bersama, jika dipakai)
└─ docs/ (dokumen ini)
```

## 5. Aturan Wajib (tidak boleh dilanggar)

1. **Riwayat transaksi tidak pernah diubah atau dihapus.** Jangan membuat endpoint `PUT/PATCH/DELETE` untuk `Transaction`/`TransactionLine`. Koreksi hanya lewat transaksi `ADJUST` baru (BR-01, BR-02).
2. **Semua perubahan stok lewat satu fungsi** di `lib/stock` yang berjalan di dalam `prisma.$transaction`. Tidak ada tempat lain yang menulis ke `StockLevel`.
3. **Pengurangan stok memakai pembaruan bersyarat atomik** (lihat `DATABASE.md` 4.3). Stok tidak boleh negatif (BR-03).
4. **Tidak ada endpoint "set stok"** (BR-04).
5. **Otorisasi di backend** untuk setiap endpoint sesuai matriks di `API.md` bagian 15. Menyembunyikan menu di UI saja tidak cukup.
6. **Validasi semua input** dengan Zod di backend; jangan percaya klien.
7. **Password** di-hash (argon2/bcrypt); jangan pernah dicatat di log.
8. **Waktu disimpan UTC**, ditampilkan WIB.
9. **Teks antarmuka Bahasa Indonesia** dengan gaya pada `DESIGN.md` bagian 7.
10. **Status selalu ikon + teks**, bukan hanya warna.
11. **Mobile-first**: setiap halaman harus layak di 360 px.
12. Jangan menambah fitur di luar `SRS.md`. Ide tambahan ditulis sebagai usulan di `docs/IDEAS.md`, bukan langsung dibuat.

## 6. Konvensi Kode

- TypeScript `strict: true`; hindari `any`.
- Nama berkas: komponen `PascalCase.tsx`, selain itu `kebab-case.ts`.
- Backend berlapis: `routes → controller → service → prisma`. Logika bisnis hanya di `service`.
- Galat memakai kelas galat aplikasi dengan `code` yang cocok dengan `API.md` (mis. `INSUFFICIENT_STOCK`).
- Respons API mengikuti format `{ data, meta }` dan `{ error: { code, message, details } }`.
- Frontend: data server lewat TanStack Query; form lewat React Hook Form + Zod; jangan simpan data server di state global.
- Komponen UI memakai token Tailwind dari `DESIGN.md`; jangan menulis warna heksadesimal langsung di komponen.
- Commit kecil dan bermakna (Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`).

## 7. Cara Bekerja per Tugas

1. Baca bagian dokumen yang relevan dan **sebutkan ID kebutuhan** yang dikerjakan (mis. `IN-01…IN-07`).
2. Buat rencana singkat (file yang akan diubah, urutan langkah) sebelum menulis kode.
3. Kerjakan **satu fase/modul** dalam satu waktu sesuai `ROADMAP.md`. Jangan loncat fase.
4. Tulis **uji** bersama kode, terutama untuk logika stok, koreksi, pinjaman, dan izin peran.
5. Jalankan: `lint`, `typecheck`, `test`, dan jalankan aplikasi untuk memastikan berjalan.
6. Akhiri dengan ringkasan: apa yang selesai, apa yang belum, asumsi yang diambil, dan hal yang perlu diputuskan pemilik proyek.

## 8. Definisi Selesai (per tugas)

- [ ] Memenuhi ID kebutuhan yang dituju di `SRS.md`
- [ ] Mengikuti kontrak `API.md` dan tampilan `DESIGN.md`
- [ ] Uji otomatis relevan ditulis dan lulus
- [ ] `lint` dan `typecheck` bersih
- [ ] Ada state memuat, kosong, galat, dan sukses pada UI yang dibuat
- [ ] Berfungsi di 360 px dan 1280 px, mode terang dan gelap
- [ ] Tidak melanggar aturan wajib di bagian 5

## 9. Hal yang Harus Ditanyakan, Bukan Ditebak

Hentikan dan tanya pemilik proyek bila menemui:
- Pertentangan antar dokumen.
- Pertanyaan terbuka di `PRD.md` bagian 12 yang memengaruhi pekerjaan (mis. perlu persetujuan sebelum ambil barang, notifikasi WhatsApp).
- Perubahan skema yang mengubah data transaksi yang sudah ada.
- Kebutuhan menambah dependensi besar atau mengganti teknologi.

## 10. Templat Perintah per Fase

> Baca `AGENTS.md`, lalu kerjakan **Fase N — <nama>** pada `ROADMAP.md`. Acuan: kebutuhan `<ID>` di `SRS.md`, kontrak di `API.md`, skema di `DATABASE.md`, tampilan di `DESIGN.md` (dan layar Stitch `<folder>`). Mulai dengan rencana singkat, kerjakan modul satu per satu, tulis uji, lalu laporkan ringkasan dan hal yang perlu keputusan saya.
