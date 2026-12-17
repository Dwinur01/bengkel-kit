# ROADMAP — BengkelKit

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **Pengembang** | Dwi (solo) |
| **Terkait** | [PRD.md](PRD.md), [SRS.md](SRS.md), [DESIGN.md](DESIGN.md), [DATABASE.md](DATABASE.md), [API.md](API.md), [AGENTS.md](AGENTS.md) |

Estimasi di bawah adalah **perkiraan kasar untuk satu pengembang dengan bantuan AI agent**, bukan komitmen. Sesuaikan dengan waktu luang di sela kuliah/skripsi.

---

## 1. Ringkasan Fase

| Fase | Fokus | Perkiraan | Hasil yang bisa dicoba |
|---|---|---|---|
| 0 | Fondasi proyek | 3–4 hari | Login + kerangka layout + database tersambung |
| 1 | Master data | 1 minggu | Barang dan lokasi bisa dikelola |
| 2 | Transaksi inti | 1,5–2 minggu | Barang masuk/keluar, riwayat, koreksi, scan QR |
| 3 | Pinjaman dan peringatan | 1 minggu | Pinjam/kembali, notifikasi, dashboard |
| 4 | Opname, laporan, label | 1–1,5 minggu | Stock opname, laporan, cetak QR, pengaturan |
| 5 | Pengerasan dan rilis | 1 minggu | Uji, keamanan, deploy, cadangan |

Prinsip: **tiap fase berakhir dengan sesuatu yang berjalan dan bisa didemokan**, lalu diuji bersama calon pengguna workshop sebelum lanjut.

---

## 2. Fase 0 — Fondasi

**Tugas**
- [ ] Buat monorepo (`apps/web`, `apps/api`, `packages/shared`) atau dua folder terpisah
- [ ] Setup TypeScript, ESLint, Prettier, Husky (opsional)
- [ ] Backend: Express + TypeScript, struktur modul, penanganan galat terpusat, logger, validasi Zod
- [ ] Database: MySQL lokal, Prisma, skema dari [DATABASE.md](DATABASE.md), migrasi awal + trigger SQL, seed
- [ ] Auth: login, refresh, logout, middleware peran, rate limit
- [ ] Frontend: Vite + React + TS + Tailwind, token desain dari [DESIGN.md](DESIGN.md), font, mode terang/gelap
- [ ] Layout global: sidebar/bottom-nav responsif, bar atas, rute terlindungi per peran
- [ ] Komponen dasar: Button, Input, Select, Badge, Card, Modal, Toast, Skeleton, EmptyState
- [ ] Halaman Login + halaman 403/404

**Selesai bila:** bisa login sebagai 3 peran, menu tampil sesuai peran, layout bagus di 360 px dan 1280 px.

## 3. Fase 1 — Master Data

**Tugas**
- [ ] API + UI Kategori, Satuan, Proyek (versi ringkas di Pengaturan)
- [ ] API + UI Lokasi: pohon, tambah/edit, aturan tak bisa dinonaktifkan bila berisi
- [ ] API + UI Barang: daftar (cari, filter, urut, paginasi, tabel↔kartu), detail, form tambah/edit
- [ ] Kode barang otomatis + cek keunikan langsung
- [ ] Stok awal sebagai transaksi `OPENING`
- [ ] Unggah foto barang (validasi, kompres)
- [ ] Pembuat QR barang dan lokasi (`ITM:`/`LOC:`)

**Selesai bila:** 30 barang dummy bisa dibuat, dicari, difilter, dan setiap barang punya QR yang bisa diunduh.

## 4. Fase 2 — Transaksi Inti

**Tugas**
- [ ] Layanan stok (service) dengan satu fungsi tunggal untuk semua perubahan stok, di dalam `$transaction`
- [ ] Penomoran `TRX-YYYYMMDD-NNNN`
- [ ] API + UI **Barang Masuk** (multi-baris)
- [ ] API + UI **Barang Keluar** (validasi stok, wajib pengambil dan keperluan, pilih lokasi asal)
- [ ] Pindah lokasi (`MOVE`)
- [ ] **Riwayat**: log global, filter, detail, ekspor, tanpa ubah/hapus
- [ ] **Koreksi**: modal + endpoint `ADJUST`, penanda "Telah dikoreksi"
- [ ] **Scan QR**: kamera, input manual, kartu hasil + aksi cepat, scan beruntun
- [ ] Uji konkurensi untuk pengurangan stok

**Selesai bila:** dua pengguna mengambil barang bersamaan tidak pernah membuat stok negatif; skrip rekonsiliasi lulus; alur scan → catat keluar ≤ 5 ketukan di HP.

## 5. Fase 3 — Pinjaman, Peringatan, Dashboard

**Tugas**
- [ ] API + UI **Peminjaman** (form pinjam/kembali, tab, status terlambat, foto kondisi)
- [ ] Kondisi rusak → perbarui kondisi alat + notifikasi Admin
- [ ] **Notifikasi**: model, API, lonceng + badge, halaman notifikasi
- [ ] Cron: pinjaman jatuh tempo/terlambat, stok menipis
- [ ] **Dashboard**: kartu ringkas, peringatan, grafik masuk vs keluar, top 5, aktivitas terbaru
- [ ] Dashboard versi Anggota

**Selesai bila:** alat yang lewat jatuh tempo muncul sebagai Terlambat dan mengirim notifikasi; dashboard memuat dalam < 3 detik.

## 6. Fase 4 — Opname, Laporan, Label, Pengaturan

**Tugas**
- [ ] **Stock Opname**: sesi, snapshot, hitung, tinjau selisih, finalisasi → koreksi otomatis, arsip
- [ ] **Laporan** (7 jenis) dengan pratinjau + ekspor xlsx/pdf/csv
- [ ] **Label QR**: pratinjau, PDF ukuran kecil/sedang/A4
- [ ] **Pengaturan** lengkap: kategori, satuan, jenis keperluan, proyek, format kode, default stok minimum, durasi pinjam, preferensi tampilan, ekspor data
- [ ] **Manajemen pengguna** lengkap + log aktivitas
- [ ] Profil dan ganti password

**Selesai bila:** satu siklus opname penuh berjalan, label QR tercetak terbaca kamera HP, semua laporan bisa diekspor.

## 7. Fase 5 — Pengerasan dan Rilis

**Tugas**
- [ ] Tinjau keamanan: header (helmet), CORS, CSRF untuk cookie refresh, batas ukuran unggahan, sanitasi
- [ ] Uji otomatis: logika stok, koreksi, pinjaman, izin peran (unit + integrasi); beberapa uji E2E (Playwright) untuk alur utama
- [ ] Audit aksesibilitas (kontras, keyboard, label)
- [ ] Uji di perangkat nyata: Chrome Android, Safari iOS (kamera + HTTPS)
- [ ] Optimasi: indeks, kueri lambat, kompres gambar, *code splitting*
- [ ] Deploy: VPS atau layanan hosting, HTTPS, variabel lingkungan, proses manager (PM2/Docker)
- [ ] Cadangan harian + uji pemulihan
- [ ] Dokumentasi pengguna singkat (panduan 1 halaman per peran) dan README pengembang
- [ ] Uji coba dengan 2–3 pengguna workshop, kumpulkan masukan

**Selesai bila:** semua poin di bagian 7 [SRS.md](SRS.md) terpenuhi.

---

## 8. Strategi Pengujian

| Jenis | Cakupan | Alat |
|---|---|---|
| Unit | Layanan stok, penomoran, status stok, perhitungan terlambat | Vitest/Jest |
| Integrasi | Endpoint transaksi, izin per peran, koreksi, opname | Supertest + database uji |
| Konkurensi | Dua permintaan keluar paralel pada stok terbatas | Skrip uji dengan `Promise.all` |
| E2E | Login, scan → keluar, masuk multi-baris, pinjam/kembali, koreksi | Playwright |
| Rekonsiliasi | `SUM(delta)` = `StockLevel` | Skrip harian + uji |
| Manual | Kamera di HP, cetak label, mode gelap, 360 px | Daftar periksa di [DESIGN.md](DESIGN.md) |

## 9. Variabel Lingkungan (`.env`)

```
DATABASE_URL="mysql://user:pass@localhost:3306/bengkelkit"
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
APP_URL=https://inventaris.contoh.id
UPLOAD_DIR=./uploads
MAX_UPLOAD_MB=5
TZ=Asia/Jakarta
ADMIN_EMAIL=
ADMIN_INITIAL_PASSWORD=
```

## 10. Risiko Jadwal dan Cara Menghadapinya

| Risiko | Cara menghadapi |
|---|---|
| Terlalu banyak layar sekaligus | Kerjakan per fase; tunda Laporan dan Label bila waktu mepet (Fase 4 bisa dipecah) |
| Kamera tidak jalan di HP saat uji lokal | Gunakan HTTPS (tunnel seperti Cloudflare Tunnel/ngrok) saat pengembangan |
| Logika stok salah dan baru ketahuan belakangan | Tulis uji stok dan konkurensi **sebelum** membangun UI Fase 2 |
| Desain Stitch belum lengkap untuk mobile | Lengkapi sebelum Fase 2, atau ikuti pola di [DESIGN.md](DESIGN.md) bagian 3 |
| Pengguna enggan memakai | Uji coba awal di Fase 2 dengan satu rak saja, perbaiki alur sebelum lanjut |

## 11. Daftar Fitur yang Ditunda (Pasca-MVP)

- Impor CSV barang dan aksi massal lanjutan
- Notifikasi WhatsApp/email
- PWA dengan mode offline dan sinkronisasi
- Denah rak visual interaktif
- Prediksi kebutuhan beli
- Persetujuan sebelum pengambilan barang tertentu (bila jawaban pertanyaan terbuka di PRD ya)
