# SRS — Software Requirements Specification
## BengkelKit: Sistem Inventaris Workshop

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **Penulis** | Dwi |
| **Acuan** | [PRD.md](PRD.md) |

---

## 1. Pendahuluan

### 1.1 Tujuan
Dokumen ini menjabarkan kebutuhan fungsional dan non-fungsional BengkelKit sebagai dasar implementasi, pengujian, dan penerimaan.

### 1.2 Cakupan
Aplikasi web (frontend + backend REST API + database) untuk pengelolaan barang, lokasi, transaksi keluar-masuk, peminjaman alat, stock opname, laporan, dan pengguna pada satu workshop.

### 1.3 Definisi

| Istilah | Arti |
|---|---|
| Barang habis pakai | Barang yang dipakai habis dan tidak kembali (baut, kabel, amplas) |
| Alat pinjaman | Barang yang dipinjam lalu dikembalikan (bor, gerinda) |
| Transaksi | Satu kejadian perubahan stok/status, terdiri dari header dan baris item |
| Koreksi | Transaksi baru yang membetulkan transaksi sebelumnya tanpa mengubahnya |
| Stock opname | Penghitungan fisik berkala untuk mencocokkan stok |
| Kode barang | Pengenal unik, format `KAT-0001` (contoh `ELK-0012`) |
| Kode lokasi | Pengenal lokasi bertingkat, contoh `RAK-A/L2/K3` |

### 1.4 Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | React + Vite + TypeScript + Tailwind CSS, Lucide, Recharts |
| Backend | Node.js + Express.js (TypeScript) |
| ORM | Prisma |
| Database | MySQL 8 |
| Autentikasi | JWT (access + refresh) dengan password di-hash bcrypt/argon2 |
| Pemindai QR | Pustaka berbasis kamera web (mis. `html5-qrcode` atau `@zxing/browser`) |
| Pembuat QR | `qrcode` |
| Ekspor | `exceljs` (xlsx), `pdfkit`/`puppeteer` (PDF), CSV |

---

## 2. Gambaran Umum Sistem

### 2.1 Arsitektur

```
[Browser / HP]  ──HTTPS──▶  [React SPA]
                                │  REST + JSON
                                ▼
                         [Express API]  ──▶ [MySQL (Prisma)]
                                │
                                └──▶ [Penyimpanan file: foto, lampiran]
```

### 2.2 Peran dan Hak Akses

| Kemampuan | Admin | Petugas | Anggota |
|---|:-:|:-:|:-:|
| Lihat barang dan lokasi | ✓ | ✓ | ✓ |
| Tambah/edit barang dan lokasi | ✓ | ✓ | ✗ |
| Catat barang masuk | ✓ | ✓ | ✗ |
| Catat barang keluar | ✓ | ✓ | ✓ (atas namanya) |
| Pinjamkan / terima kembali alat | ✓ | ✓ | Pinjam atas nama sendiri |
| Lihat riwayat | Semua | Semua | Milik sendiri |
| Buat koreksi | ✓ | ✗ | ✗ |
| Stock opname: hitung | ✓ | ✓ | ✗ |
| Stock opname: finalisasi | ✓ | ✗ | ✗ |
| Laporan | ✓ | Sebagian | ✗ |
| Kelola pengguna dan pengaturan | ✓ | ✗ | ✗ |
| Cetak label QR | ✓ | ✓ | ✗ |

Hak akses **wajib ditegakkan di backend**, bukan hanya dengan menyembunyikan menu.

---

## 3. Kebutuhan Fungsional

Prioritas: **M** = Must, **S** = Should, **C** = Could.

### 3.1 Autentikasi dan Akun (AUTH)

| ID | Kebutuhan | P |
|---|---|:-:|
| AUTH-01 | Pengguna login dengan email/username dan password | M |
| AUTH-02 | Pesan gagal login tidak membocorkan mana yang salah | M |
| AUTH-03 | Token akses berumur pendek; refresh token untuk memperpanjang sesi | M |
| AUTH-04 | Logout mencabut refresh token | M |
| AUTH-05 | Pembatasan percobaan login (rate limit) | M |
| AUTH-06 | Pengguna dapat mengganti password sendiri | M |
| AUTH-07 | Admin dapat mereset password pengguna | S |
| AUTH-08 | Pengguna nonaktif tidak dapat login | M |

### 3.2 Barang (ITEM)

| ID | Kebutuhan | P |
|---|---|:-:|
| ITEM-01 | Tambah barang: nama, kategori, jenis (habis pakai/alat), satuan, deskripsi, foto, stok minimum, lokasi default | M |
| ITEM-02 | Kode barang dibuat otomatis `PREFIKS-NNNN` per kategori; dapat diganti manual selama unik | M |
| ITEM-03 | Validasi keunikan kode secara langsung saat mengetik | S |
| ITEM-04 | Stok awal tercatat sebagai transaksi bertipe `OPENING` | M |
| ITEM-05 | Field stok tidak dapat diedit langsung di form edit | M |
| ITEM-06 | Daftar barang: pencarian (nama/kode/lokasi), filter (kategori, jenis, lokasi, status stok, status pinjaman), urutan, paginasi | M |
| ITEM-07 | Status stok dihitung: **Aman** (> min), **Menipis** (≤ min dan > 0), **Habis** (= 0) | M |
| ITEM-08 | Detail barang: ringkasan, riwayat, lokasi (rincian per lokasi), lampiran | M |
| ITEM-09 | Barang dinonaktifkan, bukan dihapus, jika sudah punya riwayat | M |
| ITEM-10 | Aksi massal: cetak QR, ubah lokasi, ekspor | C |
| ITEM-11 | Impor barang dari CSV | C |
| ITEM-12 | Foto barang diunggah (jpg/png/webp, maks 5 MB) dan dikompres | S |

### 3.3 Lokasi (LOC)

| ID | Kebutuhan | P |
|---|---|:-:|
| LOC-01 | Lokasi berbentuk pohon bertingkat tak terbatas kedalaman (disarankan 4 tingkat) | M |
| LOC-02 | Kode lokasi unik dan ditampilkan dalam format jalur (`RAK-A/L2/K3`) | M |
| LOC-03 | Satu barang dapat berada di beberapa lokasi dengan jumlah masing-masing | M |
| LOC-04 | Lokasi tidak dapat dihapus jika masih berisi stok atau punya sub-lokasi | M |
| LOC-05 | Memindahkan barang antar lokasi tercatat sebagai transaksi `MOVE` | M |
| LOC-06 | Halaman lokasi menampilkan isi (barang dan jumlah) tiap node | M |
| LOC-07 | Label QR untuk lokasi; scan menampilkan isinya | S |

### 3.4 Barang Masuk (IN)

| ID | Kebutuhan | P |
|---|---|:-:|
| IN-01 | Satu transaksi dapat memuat banyak baris item | M |
| IN-02 | Header: tanggal-jam (default sekarang), sumber (Pembelian, Kiriman, Pengembalian dari proyek, Hibah, Lainnya), no. referensi (opsional) | M |
| IN-03 | Baris: barang (cari/scan), jumlah > 0, lokasi simpan, catatan | M |
| IN-04 | Mode scan beruntun menambah baris per scan | S |
| IN-05 | Konfirmasi ringkasan sebelum simpan | M |
| IN-06 | Penyimpanan bersifat atomik: semua baris berhasil atau tidak sama sekali | M |
| IN-07 | Stok per lokasi bertambah sesuai jumlah | M |

### 3.5 Barang Keluar (OUT)

| ID | Kebutuhan | P |
|---|---|:-:|
| OUT-01 | Header wajib: pengambil, keperluan (Proyek/Pekerjaan, Perbaikan, Pemakaian harian, Lainnya), nama proyek/keterangan | M |
| OUT-02 | Pengambil default pengguna login; Petugas/Admin boleh memilih orang lain | M |
| OUT-03 | Baris menampilkan stok tersedia; jumlah melebihi stok ditolak dengan pesan "Stok hanya tersisa N satuan" | M |
| OUT-04 | Pengurangan stok atomik dan aman dari kondisi balapan (lihat 5.3) | M |
| OUT-05 | Setelah simpan, jika stok ≤ minimum, tampilkan peringatan dan buat notifikasi | M |
| OUT-06 | Memilih alat pinjaman mengalihkan ke alur Pinjam | S |
| OUT-07 | Jika barang ada di beberapa lokasi, pengguna memilih lokasi asal | M |

### 3.6 Peminjaman dan Pengembalian (LOAN)

| ID | Kebutuhan | P |
|---|---|:-:|
| LOAN-01 | Hanya alat berstatus Tersedia yang dapat dipinjam | M |
| LOAN-02 | Form pinjam: alat, peminjam, keperluan, tanggal pinjam, tanggal jatuh tempo, kondisi awal (+ foto opsional) | M |
| LOAN-03 | Form kembali: pilih pinjaman aktif/scan alat, kondisi akhir (baik/ringan/rusak) + catatan/foto, lokasi simpan | M |
| LOAN-04 | Jika kondisi akhir rusak: kondisi alat diperbarui dan Admin diberi notifikasi | M |
| LOAN-05 | Pinjaman lewat jatuh tempo berstatus Terlambat (dihitung dari tanggal, bukan disimpan) | M |
| LOAN-06 | Tab: Sedang Dipinjam, Terlambat, Riwayat Pinjaman | M |
| LOAN-07 | Tombol "Kirim Pengingat" membuat notifikasi ke peminjam | S |
| LOAN-08 | Pinjam dan kembali tercatat sebagai transaksi `LOAN` dan `RETURN` | M |

### 3.7 Riwayat dan Koreksi (HIST)

| ID | Kebutuhan | P |
|---|---|:-:|
| HIST-01 | Log global semua transaksi dengan kolom: waktu, jenis, barang, jumlah (+/−), lokasi, pelaku, keperluan, no. transaksi | M |
| HIST-02 | Filter: rentang tanggal, jenis, barang, pelaku, lokasi, proyek; pencarian bebas | M |
| HIST-03 | **Tidak ada** fitur ubah atau hapus transaksi, di UI maupun API | M |
| HIST-04 | "Buat Koreksi" membuat transaksi `ADJUST` baru dengan alasan wajib, menaut ke transaksi asal | M |
| HIST-05 | Transaksi yang sudah dikoreksi diberi penanda "Telah dikoreksi" dengan tautan ke koreksinya | M |
| HIST-06 | Panel detail transaksi menampilkan seluruh informasi dan lampiran | S |
| HIST-07 | Ekspor riwayat (xlsx/pdf/csv) mengikuti filter aktif | S |
| HIST-08 | Anggota hanya melihat riwayat miliknya | M |

### 3.8 Scan QR (SCAN)

| ID | Kebutuhan | P |
|---|---|:-:|
| SCAN-01 | Halaman scan memakai kamera, dengan senter, ganti kamera, dan input kode manual | M |
| SCAN-02 | Hasil scan barang menampilkan kartu: foto, nama, kode, lokasi, stok, status, dan aksi sesuai kondisi (Keluar, Masuk, Pinjam/Kembali, Detail) | M |
| SCAN-03 | Hasil scan lokasi menampilkan isi lokasi | S |
| SCAN-04 | Kode tak dikenal menampilkan pesan dan tawaran menambah barang baru (Admin/Petugas) | S |
| SCAN-05 | Isi QR berupa kode saja (mis. `ITM:ELK-0012`, `LOC:RAK-A/L2/K3`), bukan URL penuh | M |

### 3.9 Stock Opname (OPN)

| ID | Kebutuhan | P |
|---|---|:-:|
| OPN-01 | Buat sesi: nama, tanggal, cakupan (semua/per lokasi/per kategori) | S |
| OPN-02 | Saat sesi dibuat, sistem membekukan **snapshot stok sistem** sebagai pembanding | S |
| OPN-03 | Hitung fisik per barang; opsi menyembunyikan stok sistem agar tidak bias | S |
| OPN-04 | Tinjau hanya barang yang selisih, dengan alasan | S |
| OPN-05 | Finalisasi (Admin) membuat transaksi koreksi otomatis untuk setiap selisih | S |
| OPN-06 | Sesi berstatus Draft dapat dilanjutkan; sesi final menjadi arsip yang dapat diunduh | S |

### 3.10 Dashboard dan Laporan (DASH, REP)

| ID | Kebutuhan | P |
|---|---|:-:|
| DASH-01 | Kartu ringkasan: total jenis barang, menipis, sedang dipinjam, transaksi hari ini; tiap kartu dapat diklik ke daftar terfilter | S |
| DASH-02 | Peringatan: stok menipis/habis dan pinjaman terlambat | S |
| DASH-03 | Grafik transaksi masuk vs keluar (7/30 hari) | S |
| DASH-04 | Top 5 barang paling sering keluar | S |
| DASH-05 | 10 aktivitas terbaru | S |
| REP-01 | Laporan: ringkasan stok, menipis/habis, mutasi barang, paling sering/jarang bergerak, aktivitas per pengguna/proyek, pinjaman, hasil opname | S |
| REP-02 | Setiap laporan punya pratinjau, filter tanggal, dan ekspor xlsx/pdf/csv | S |

### 3.11 Notifikasi (NOTIF)

| ID | Kebutuhan | P |
|---|---|:-:|
| NOTIF-01 | Notifikasi dalam aplikasi untuk: stok menipis/habis, pinjaman jatuh tempo/terlambat, alat kembali rusak, selisih opname | M |
| NOTIF-02 | Ikon lonceng dengan badge jumlah belum dibaca; tandai dibaca; tandai semua dibaca | M |
| NOTIF-03 | Tiap notifikasi memiliki tautan aksi | S |
| NOTIF-04 | Pemeriksaan pinjaman terlambat dan stok menipis berjalan terjadwal (cron harian) | S |

### 3.12 Pengguna dan Pengaturan (USER, SET)

| ID | Kebutuhan | P |
|---|---|:-:|
| USER-01 | Admin menambah, mengedit, mengubah peran, menonaktifkan, dan mereset password pengguna | M |
| USER-02 | Pengguna tidak dihapus permanen | M |
| USER-03 | Log aktivitas per pengguna | S |
| SET-01 | Kelola kategori (nama, prefiks kode), satuan, jenis keperluan, proyek | S |
| SET-02 | Format penomoran kode dan pratinjaunya | S |
| SET-03 | Default stok minimum, durasi pinjam standar, aturan pengingat | S |
| SET-04 | Cetak label QR: pilih barang/lokasi, ukuran (kecil, sedang, lembar A4), isi label, pratinjau | S |
| SET-05 | Preferensi tampilan: tema terang/gelap/sistem, format tanggal | S |
| SET-06 | Ekspor seluruh data sebagai cadangan | C |

---

## 4. Aturan Bisnis

| ID | Aturan |
|---|---|
| BR-01 | Transaksi dan barisnya tidak dapat diubah atau dihapus (API tidak menyediakan, database memblokir) |
| BR-02 | Koreksi hanya lewat transaksi `ADJUST` baru dengan alasan wajib dan referensi transaksi asal |
| BR-03 | Stok per lokasi dan total tidak boleh negatif |
| BR-04 | Stok berubah hanya melalui transaksi; tidak ada endpoint "set stok" |
| BR-05 | Kode barang dan kode lokasi unik (tidak peka huruf besar-kecil) |
| BR-06 | Alat pinjaman memiliki paling banyak satu pinjaman aktif |
| BR-07 | Pengguna, barang, dan lokasi yang sudah punya riwayat hanya dapat dinonaktifkan |
| BR-08 | Nomor transaksi berformat `TRX-YYYYMMDD-NNNN`, berurutan per hari |
| BR-09 | Waktu disimpan UTC, ditampilkan sesuai zona waktu WIB (Asia/Jakarta) |
| BR-10 | Jumlah berupa angka > 0; satuan pecahan (meter, kg) mendukung hingga 3 desimal |

---

## 5. Kebutuhan Non-Fungsional

### 5.1 Kinerja
- Halaman utama termuat < 3 detik pada jaringan 4G.
- API membalas < 500 ms untuk 95% permintaan baca; < 1 detik untuk transaksi.
- Pencarian barang merespons < 300 ms untuk hingga 10.000 barang (gunakan indeks).

### 5.2 Keamanan
- Semua lalu lintas lewat HTTPS.
- Password di-hash (argon2/bcrypt); tidak pernah disimpan atau dicatat dalam teks biasa.
- Otorisasi per peran ditegakkan di setiap endpoint; validasi input dengan skema (mis. Zod).
- Perlindungan terhadap SQL injection (Prisma), XSS, CSRF, dan pembatasan laju.
- Unggahan file divalidasi tipe dan ukuran; nama file diacak.
- Audit log untuk aksi sensitif (login, ubah peran, finalisasi opname, koreksi).

### 5.3 Integritas Data dan Konkurensi
- Setiap transaksi stok dijalankan dalam **satu transaksi database**.
- Pengurangan stok memakai pembaruan bersyarat atomik: `UPDATE ... SET qty = qty - ? WHERE ... AND qty >= ?`; jika 0 baris terpengaruh, tolak dengan pesan stok tidak cukup.
- Trigger/izin database memblokir `UPDATE`/`DELETE` pada tabel transaksi.
- Cadangan database harian dengan retensi minimal 14 hari.

### 5.4 Kegunaan
- Bahasa antarmuka: Indonesia; kalimat singkat dan sopan.
- Alur utama (scan → catat keluar) maksimal 5 ketukan.
- Responsif di 360, 640, 1024, 1280 px; area sentuh ≥ 44×44 px.
- Memenuhi WCAG 2.1 AA: kontras, fokus terlihat, navigasi papan ketik, label ARIA.

### 5.5 Keandalan dan Pemeliharaan
- Ketersediaan target 99% pada jam kerja.
- Kode ber-TypeScript, memiliki linting, dan pengujian otomatis untuk logika stok.
- Konfigurasi lewat variabel lingkungan (`.env`); skrip migrasi dan seed tersedia.

### 5.6 Kompatibilitas
- Peramban: Chrome, Edge, Firefox, Safari (2 versi terakhir); Chrome Android dan Safari iOS untuk kamera.
- Akses kamera mensyaratkan HTTPS.

---

## 6. Kasus Penggunaan Utama

### UC-01 Catat barang keluar via scan
- **Aktor:** Anggota/Petugas
- **Prasyarat:** Sudah login; barang punya label QR
- **Alur utama:** Buka Scan → arahkan kamera ke QR → kartu barang muncul → pilih Catat Keluar → atur jumlah → isi keperluan/proyek → Simpan → konfirmasi
- **Alur alternatif:** Jumlah > stok → pesan "Stok hanya tersisa N" dan simpan ditolak. QR tak terbaca → input kode manual.
- **Pascakondisi:** Stok berkurang; transaksi `OUT` tercatat; bila stok ≤ minimum, notifikasi dibuat.

### UC-02 Terima barang masuk
- **Aktor:** Petugas
- **Alur utama:** Barang Masuk → isi sumber/no. referensi → tambah baris (cari atau scan beruntun) → atur jumlah dan lokasi → tinjau ringkasan → Simpan
- **Pascakondisi:** Stok per lokasi bertambah; satu transaksi `IN` dengan banyak baris.

### UC-03 Pinjam dan kembalikan alat
- **Aktor:** Petugas/Anggota
- **Alur utama:** Scan alat → Pinjam → isi peminjam, jatuh tempo, kondisi awal → Simpan. Saat kembali: Scan → Kembalikan → kondisi akhir, lokasi → Simpan.
- **Alur alternatif:** Alat kembali rusak → kondisi diperbarui, Admin dinotifikasi. Lewat jatuh tempo → status Terlambat.

### UC-04 Koreksi kesalahan
- **Aktor:** Admin
- **Alur utama:** Riwayat → pilih transaksi → Buat Koreksi → isi jumlah/arah koreksi dan alasan → Simpan
- **Pascakondisi:** Transaksi `ADJUST` baru menaut ke transaksi asal; transaksi asal bertanda "Telah dikoreksi".

### UC-05 Stock opname
- **Aktor:** Petugas (hitung), Admin (finalisasi)
- **Alur utama:** Buat sesi → hitung fisik → tinjau selisih → Admin finalisasi → koreksi otomatis dibuat → laporan arsip tersedia.

---

## 7. Kriteria Penerimaan MVP

1. Pengguna dapat login sesuai perannya dan hak akses ditegakkan di backend.
2. Barang dapat dibuat dengan kode otomatis, lokasi, dan stok awal.
3. Barang masuk dan keluar multi-baris tersimpan atomik; stok tidak pernah negatif, termasuk saat dua pengguna mencatat bersamaan.
4. Alat dapat dipinjam, dikembalikan, dan ditandai terlambat.
5. Riwayat tidak dapat diubah/dihapus lewat UI, API, maupun langsung di database; koreksi bekerja.
6. Scan QR barang dan lokasi bekerja di Chrome Android dan Safari iOS.
7. Peringatan stok menipis dan pinjaman terlambat muncul.
8. Seluruh layar dapat dipakai nyaman di HP (360 px) dan desktop.
9. Pengujian otomatis lulus untuk logika stok, koreksi, dan pinjaman.

---

## 8. Matriks Keterlacakan Ringkas

| Fitur PRD | Kebutuhan SRS |
|---|---|
| F-01 | AUTH-01…08 |
| F-02 | ITEM-01…12 |
| F-03 | LOC-01…07 |
| F-04 | IN-01…07 |
| F-05 | OUT-01…07 |
| F-06 | HIST-01…08 |
| F-07 | LOAN-01…08 |
| F-09 | SCAN-01…05 |
| F-10 | NOTIF-01…04 |
| F-12, F-14 | DASH-01…05, REP-01…02 |
| F-13 | OPN-01…06 |
| F-15, F-16, F-11 | USER-01…03, SET-01…06 |
