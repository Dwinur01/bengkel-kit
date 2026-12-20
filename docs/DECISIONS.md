# DECISIONS — Log Keputusan

Catat keputusan teknis penting beserta alasannya (misalnya argon2 vs bcrypt, perbaikan skema Prisma).

| Tanggal | Keputusan | Alasan | Fase |
|---|---|---|---|
| 2026-12-18 | Hashing password menggunakan `argon2` (`argon2id`) dan dummy hash valid saat modul dimuat | Tahan terhadap serangan GPU/ASIC dan menjaga waktu verifikasi sebanding saat user tidak ditemukan | Fase 0 |
| 2026-12-18 | Refresh token acak disimpan di database sebagai hash SHA-256 dan dirotasi secara atomik (`updateMany` + `revokedAt: null`) | Token mentah tidak tersimpan di DB jika terjadi kebocoran, dan rotasi atomik mencegah dua permintaan bersamaan memakai token yang sama | Fase 0 |
| 2026-12-18 | Cookie refresh memakai `httpOnly`, `sameSite=strict`, `secure` (production), dan `path=/api/v1/auth` | Mencegah akses JS (XSS), membatasi pengiriman cookie hanya ke endpoint auth, dan memitigasi CSRF (memerlukan web dan API di site yang sama) | Fase 0 |
| 2026-12-18 | Konfigurasi `trust proxy` Express dikendalikan via env `TRUST_PROXY` (default `false`; angka = jumlah hop) | Menghindari spoofing header `X-Forwarded-For` untuk rate limiter saat API berjalan langsung tanpa reverse proxy | Fase 0 |
| 2026-12-18 | Menghapus `JWT_REFRESH_SECRET` dari env dan konfigurasi uji | Refresh token menggunakan token acak (`crypto.randomBytes`) yang di-hash SHA-256 di DB, bukan JWT, sehingga secret tersebut tidak terpakai | Fase 0 |
| 2026-12-18 | Uji integrasi memakai `globalSetup` untuk `prisma migrate reset --force --skip-seed` ke `TEST_DATABASE_URL` dengan pengaman akhiran `_test` | Trigger mencegah penghapusan transaksi pada `beforeEach`, sehingga reset di awal run menjamin DB bersih sekaligus melindungi DB utama | Fase 0 |
| 2026-12-20 | `postinstall` di `apps/api` hanya menjalankan `prisma generate` bila CLI `prisma` tersedia | Menjaga `prisma` tetap di `devDependencies` agar instalasi produksi (`npm ci --omit=dev`) tidak gagal dan tetap otomatis di `npm ci` biasa | Fase 0 |
