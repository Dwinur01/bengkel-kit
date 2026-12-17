# PRD — BengkelKit: Sistem Inventaris Workshop

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **Penulis** | Dwi |
| **Status** | Siap dipakai sebagai acuan pengembangan MVP |
| **Dokumen terkait** | [SRS.md](SRS.md), [DESIGN.md](DESIGN.md), [DATABASE.md](DATABASE.md), [API.md](API.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](AGENTS.md) |

---

## 1. Ringkasan

**BengkelKit** adalah aplikasi web responsif untuk mencatat barang, lokasi penyimpanan, dan riwayat keluar-masuk barang di sebuah workshop. Setiap barang punya kode unik dan lokasi yang jelas; setiap perpindahan barang tercatat (siapa, kapan, berapa, untuk apa) dan tidak dapat dihapus. Stok dihitung otomatis dari transaksi.

## 2. Latar Belakang dan Masalah

Tanpa sistem yang rapi, workshop biasanya mengalami:

1. Barang sulit ditemukan karena tidak ada kode dan lokasi baku.
2. Tidak diketahui siapa yang mengambil barang atau untuk keperluan apa.
3. Stok di catatan berbeda dengan stok fisik, sehingga pembelian terlambat atau berlebih.
4. Alat yang dipinjam tidak kembali atau kembali rusak tanpa jejak.
5. Pencatatan manual (buku/chat) lambat, mudah salah, dan sulit direkap.

## 3. Tujuan dan Metrik Keberhasilan

| Tujuan | Metrik | Target |
|---|---|---|
| Pencatatan cepat | Waktu catat barang keluar via scan QR | < 15 detik |
| Stok akurat | Selisih stok sistem vs fisik saat stock opname | ≤ 2% barang |
| Jejak lengkap | Transaksi dengan pelaku dan keperluan terisi | 100% |
| Pencarian cepat | Waktu menemukan lokasi barang | < 10 detik |
| Disiplin pinjaman | Alat terlambat kembali | < 10% dari pinjaman |
| Adopsi | Transaksi dicatat lewat sistem (bukan manual) | ≥ 90% setelah 1 bulan |

## 4. Non-Tujuan (di luar cakupan versi 1)

- Integrasi akuntansi, pajak, atau invoice.
- Manajemen banyak cabang/gudang (multi-tenant).
- Aplikasi native iOS/Android (cukup web responsif/PWA).
- Pemesanan otomatis ke supplier.
- Integrasi perangkat keras barcode khusus (kamera HP sudah cukup).

## 5. Pengguna (Persona)

| Peran | Deskripsi | Kebutuhan utama |
|---|---|---|
| **Admin** | Pemilik/pengelola workshop | Kontrol penuh, laporan, koreksi, stock opname, kelola pengguna |
| **Petugas Gudang** | Penjaga/pencatat barang | Catat masuk/keluar/pinjam/kembali dengan cepat, cetak label QR, stock opname |
| **Anggota/Teknisi** | Pekerja/pengguna workshop | Cari barang dan lokasinya, ambil/pinjam barang, lihat pinjaman sendiri |

## 6. Cakupan Fitur

### 6.1 MVP (Fase 1–3)

| ID | Fitur | Prioritas |
|---|---|---|
| F-01 | Login, logout, manajemen sesi, peran | Must |
| F-02 | Master barang (kode otomatis, kategori, satuan, jenis, foto, stok minimum) | Must |
| F-03 | Master lokasi bertingkat (Ruangan → Rak → Laci → Kotak) | Must |
| F-04 | Barang masuk (multi-baris) | Must |
| F-05 | Barang keluar (multi-baris, wajib pengambil dan keperluan) | Must |
| F-06 | Riwayat transaksi permanen + transaksi koreksi | Must |
| F-07 | Peminjaman dan pengembalian alat | Must |
| F-08 | Pencarian global dan filter barang | Must |
| F-09 | Scan QR (barang dan lokasi) lewat kamera | Must |
| F-10 | Peringatan stok menipis dan pinjaman terlambat | Must |
| F-11 | Cetak label QR (barang dan lokasi) | Should |
| F-12 | Dashboard ringkasan | Should |
| F-13 | Stock opname | Should |
| F-14 | Laporan dan ekspor (Excel/PDF/CSV) | Should |
| F-15 | Manajemen pengguna | Must |
| F-16 | Pengaturan (kategori, satuan, keperluan, proyek, format kode) | Should |

### 6.2 Fase Berikutnya (Could/Won't untuk MVP)

- Pindah lokasi massal dan impor CSV barang.
- Notifikasi email/WhatsApp untuk pinjaman terlambat.
- Mode offline (PWA) dengan sinkronisasi.
- Denah rak visual interaktif.
- Perkiraan kebutuhan beli dari pola pemakaian.

## 7. User Stories Utama

1. Sebagai **teknisi**, saya ingin scan QR barang lalu mencatat pengambilan dalam beberapa ketukan agar tidak menghambat pekerjaan.
2. Sebagai **petugas**, saya ingin mencatat banyak barang masuk sekaligus dari satu kiriman agar hemat waktu.
3. Sebagai **petugas**, saya ingin tahu siapa yang sedang meminjam alat tertentu dan kapan harus kembali.
4. Sebagai **teknisi**, saya ingin mencari barang dan langsung melihat lokasi rak-nya.
5. Sebagai **admin**, saya ingin melihat barang yang hampir habis agar bisa membeli tepat waktu.
6. Sebagai **admin**, saya ingin riwayat tidak bisa dihapus, dan kesalahan dikoreksi lewat transaksi baru agar jejak audit utuh.
7. Sebagai **admin**, saya ingin stock opname berkala untuk mencocokkan stok sistem dengan fisik.
8. Sebagai **admin**, saya ingin laporan pemakaian per proyek dan per orang untuk evaluasi biaya.

## 8. Aturan Bisnis Kunci

- **BR-01** Riwayat transaksi tidak dapat diubah atau dihapus oleh siapa pun.
- **BR-02** Kesalahan dikoreksi dengan transaksi koreksi baru yang wajib berisi alasan dan menaut ke transaksi asal.
- **BR-03** Stok tidak boleh negatif.
- **BR-04** Stok tidak diedit langsung; hanya berubah lewat transaksi.
- **BR-05** Kode barang unik; lokasi dilarang dihapus jika masih berisi stok.
- **BR-06** Alat pinjaman hanya bisa dipinjam jika berstatus Tersedia.
- **BR-07** Pengguna tidak dihapus permanen, hanya dinonaktifkan.

Daftar lengkap ada di [SRS.md](SRS.md).

## 9. Peta Layar (Hasil Desain Stitch)

Desain UI sudah dibuat di Stitch dengan 16 layar. Pemetaan ke fitur:

| Layar (folder Stitch) | Fitur |
|---|---|
| `login_sistem_inventaris_workshop` | F-01 |
| `dashboard_sistem_inventaris_workshop` | F-12 |
| `daftar_barang_sistem_inventaris_workshop` | F-02, F-08 |
| `detail_barang_alt_0003_bor_tangan` | F-02, F-06, F-07 |
| `form_tambah_barang_sistem_inventaris_workshop` | F-02 |
| `barang_masuk_sistem_inventaris_workshop` | F-04 |
| `barang_keluar_sistem_inventaris_workshop` | F-05 |
| `peminjaman_pengembalian_sistem_inventaris_workshop` | F-07 |
| `scan_qr_catat_cepat_mobile` | F-09 |
| `lokasi_penyimpanan_sistem_inventaris_workshop` | F-03 |
| `riwayat_transaksi_sistem_inventaris_workshop` | F-06 |
| `stock_opname_sistem_inventaris_workshop` | F-13 |
| `laporan_sistem_inventaris_workshop` | F-14 |
| `manajemen_pengguna_sistem_inventaris_workshop` | F-15 |
| `pengaturan_cetak_label_qr_sistem_inventaris_workshop` | F-11, sebagian F-16 |
| `notifikasi_profil_sistem_inventaris_workshop` | F-10, profil |

**Celah desain yang harus dilengkapi** (lihat [DESIGN.md](DESIGN.md) bagian 9): versi mobile untuk semua layar selain Scan QR, pengaturan master data (kategori, satuan, keperluan, proyek, cadangan), dan form/modal koreksi transaksi.

## 10. Asumsi dan Ketergantungan

- Satu workshop, satu gudang, jumlah pengguna kecil-menengah (≤ 50).
- Pengguna memiliki HP dengan kamera dan koneksi internet di area workshop.
- Server dapat dijalankan di VPS atau layanan hosting biasa; database MySQL.

## 11. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Pengguna enggan mencatat | Data tidak akurat | Alur scan super singkat, QR di setiap rak dan barang |
| Kamera sulit memindai QR (cahaya/debu) | Pencatatan lambat | Input kode manual, senter, label ukuran besar |
| Salah input jumlah | Stok melenceng | Konfirmasi sebelum simpan, koreksi terjejak, stock opname rutin |
| Dua orang mengambil barang bersamaan | Stok negatif/ganda | Pembaruan stok atomik di database (lihat DATABASE.md) |
| Ruang lingkup melebar | Jadwal molor | Patuhi MVP, fitur lain masuk fase berikutnya |

## 12. Pertanyaan Terbuka

1. Apakah ada **alat pinjaman**, atau semua barang habis pakai? (Dokumen ini mengasumsikan keduanya ada.)
2. Berapa jumlah pengguna dan barang perkiraan? (Menentukan kebutuhan paginasi dan indeks.)
3. Apakah perlu **persetujuan** sebelum anggota mengambil barang tertentu?
4. Apakah barang bisa tersebar di beberapa lokasi sekaligus? (Dokumen ini mengasumsikan ya.)
5. Apakah perlu notifikasi di luar aplikasi (WhatsApp/email)?
6. Di mana aplikasi akan di-hosting, dan apakah perlu cadangan otomatis?
