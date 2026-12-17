# DESIGN — BengkelKit

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **Sumber** | Design system dan 16 layar hasil Stitch (`stitch_workshop_inventory_management_system`) |
| **Terkait** | [PRD.md](PRD.md), [SRS.md](SRS.md) |

Dokumen ini adalah acuan implementasi UI. Jika ada beda antara dokumen ini dan HTML hasil Stitch, **dokumen ini yang menang**, kecuali kamu memutuskan lain.

---

## 1. Prinsip Desain

1. **Cepat dipindai**: angka stok, kode, dan status terbaca sekilas.
2. **Fungsional, bukan dekoratif**: tanpa elemen hias yang mengganggu.
3. **Mobile-first untuk pencatatan**: aksi utama dalam jangkauan ibu jari.
4. **Status tidak hanya warna**: selalu ada ikon dan label teks.
5. **Aman dari salah ketuk**: aksi final (simpan transaksi, finalisasi opname) selalu ada konfirmasi.

## 2. Design Tokens

### 2.1 Warna

| Token | Terang | Gelap | Pemakaian |
|---|---|---|---|
| `primary` | `#EA580C` | `#EA580C` | Tombol utama, menu aktif |
| `on-primary` | `#0F172A` | `#0F172A` | Teks di atas primary (kontras lebih baik daripada putih) |
| `primary-soft` | `#FFEDE7` | — | Latar item aktif/hover |
| `background` | `#F8FAFC` | `#0B1220` | Latar halaman |
| `surface` | `#FFFFFF` | `#1E293B` | Kartu, panel |
| `surface-variant` | `#F1F5F9` | `#0F172A` | Header tabel, area sekunder |
| `on-surface` | `#0F172A` | `#F8FAFC` | Teks utama |
| `on-surface-variant` | `#475569` | `#94A3B8` | Teks sekunder |
| `outline` | `#E2E8F0` | `#334155` | Border 1px |
| `outline-strong` | `#CBD5E1` | `#475569` | Border input fokus/hover |

**Warna semantik** (selalu dengan pasangan `soft` untuk latar badge):

| Makna | Warna | Soft | Teks di soft | Dipakai untuk |
|---|---|---|---|---|
| Sukses | `#16A34A` | `#DCFCE7` | `#14532D` | Aman, Dikembalikan |
| Peringatan | `#EAB308` | `#FEF9C3` | `#713F12` | Menipis |
| Bahaya | `#DC2626` | `#FEE2E2` | `#7F1D1D` | Habis, Terlambat, Rusak |
| Info/Dipinjam | `#2563EB` | `#DBEAFE` | `#1E3A8A` | Dipinjam, informasi |
| Netral | `#64748B` | — | `#FFFFFF` | Info umum |

### 2.2 Tipografi

- **Plus Jakarta Sans**: seluruh antarmuka.
- **JetBrains Mono** (`tabular-nums`): kode barang (`MEK-0001`), kode lokasi (`RAK-A/L2/K3`), nomor transaksi, angka stok.
- Ikon: **Lucide**.

| Token | Ukuran / Tinggi baris | Bobot | Pemakaian |
|---|---|---|---|
| `headline-lg` | 28 / 36 (mobile 24 / 32) | 600 | Judul halaman |
| `headline-md` | 18 / 26 | 600 | Judul seksi |
| `title-md` | 16 / 24 | 600 | Judul kartu |
| `body-md` | 14 / 22 | 400 | Isi |
| `label-lg` | 14 / 20 | 600 | Label tombol/form |
| `label-sm` | 12 / 16 | 500 | Keterangan, badge |
| `mono-md` | 14 / 20 | 500 | Kode (normal) |
| `mono-sm` | 12 / 16 | 500 | Kode (rapat) |

### 2.3 Jarak, Bentuk, Elevasi

- **Jarak** kelipatan 4px: `xs 4`, `sm 8`, `md 12`, `lg 16`, `xl 24`, `section 32`, margin halaman 24.
- **Radius**: 6px (badge kecil), 8px (tombol, input), 12px (kartu, panel), pill (chip).
- **Elevasi**: dibangun dari beda `background` vs `surface` + border 1px; bayangan sangat tipis hanya untuk kartu interaktif, dropdown, bottom sheet, modal.
- **Animasi**: transisi 150–200 ms, skeleton saat memuat, toast naik/turun; hormati `prefers-reduced-motion`.

### 2.4 Snippet Tailwind

```ts
// tailwind.config.ts (ringkas)
export default {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#EA580C', soft: '#FFEDE7' },
        success: { DEFAULT: '#16A34A', soft: '#DCFCE7' },
        warning: { DEFAULT: '#EAB308', soft: '#FEF9C3' },
        danger:  { DEFAULT: '#DC2626', soft: '#FEE2E2' },
        info:    { DEFAULT: '#2563EB', soft: '#DBEAFE' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { md: '8px', xl: '12px' },
    },
  },
}
```

Simpan warna latar/teks sebagai CSS variable (`--bg`, `--surface`, `--text`, …) yang berganti di `.dark`, lalu rujuk lewat Tailwind agar mode gelap konsisten.

---

## 3. Navigasi dan Tata Letak

| Lebar | Pola |
|---|---|
| ≥ 1024 px | Sidebar kiri (dapat diciutkan) + bar atas |
| 640–1023 px | Sidebar ikon saja |
| < 640 px | **Bottom nav** 5 item: Beranda, Barang, **Scan (tombol bulat tengah)**, Riwayat, Menu |

- **Sidebar**: Dashboard, Barang, Barang Masuk, Barang Keluar, Peminjaman, Lokasi, Riwayat, Stock Opname, Laporan, Pengguna, Pengaturan. Item disembunyikan menurut peran.
- **Bar atas**: pencarian global (tombol `/` memfokuskannya), tombol Scan QR, lonceng notifikasi + badge, toggle tema, menu profil.
- **Mobile**: item di luar 5 utama masuk halaman **Menu**; aksi cepat Catat Masuk/Keluar sebagai tombol aksi mengambang.
- Halaman detail memakai breadcrumb dan tombol kembali.

## 4. Komponen

| Komponen | Catatan |
|---|---|
| Button | Varian primer, sekunder, bahaya, ghost, ikon; ukuran S/M/L; state loading dan disabled |
| Input, Select berpencarian, DatePicker, DateRange | Label di atas, pesan galat inline |
| **LocationPicker** | Pemilih bertingkat Rak → Laci → Kotak, bisa scan QR lokasi |
| **ItemPicker** | Cari + pratinjau foto/kode/stok + tombol scan |
| **QuantityStepper** | Tombol −/+ besar (≥ 44 px), input angka, mendukung desimal untuk meter/kg |
| StatusBadge | Stok: Aman/Menipis/Habis. Pinjaman: Dipinjam/Terlambat/Dikembalikan. Jenis: Habis pakai/Alat. Semua pakai ikon + teks |
| TransactionTypeBadge | Masuk, Keluar, Pinjam, Kembali, Pindah, Koreksi, Stok awal |
| ItemCard / ItemRow | Kartu di mobile, baris tabel di desktop |
| StatCard | Klik menuju daftar terfilter |
| DataTable | Header lengket, pilih baris, urutan, paginasi |
| Timeline | Riwayat per barang dengan saldo setelah transaksi |
| BottomSheet, Modal, ConfirmDialog | Konfirmasi aksi penting |
| Toast | Sukses/galat/info |
| Banner | Peringatan stok menipis, offline |
| Skeleton, EmptyState | Ilustrasi + tombol tindakan |
| Tabs, Breadcrumb, Avatar, FilterChip | — |
| PhotoUploader | Pratinjau, ambil dari kamera, hapus |
| QRCard | Tampil dan unduh QR |

## 5. Peta Layar

Setiap layar punya referensi HTML di folder Stitch. Gunakan sebagai **acuan visual**, bukan kode siap pakai (lihat bagian 9).

| # | Layar | Folder Stitch | Rute | Peran |
|---|---|---|---|---|
| 1 | Login | `login_sistem_inventaris_workshop` | `/login` | Semua |
| 2 | Dashboard | `dashboard_sistem_inventaris_workshop` | `/` | Semua |
| 3 | Daftar Barang | `daftar_barang_sistem_inventaris_workshop` | `/barang` | Semua |
| 4 | Detail Barang | `detail_barang_alt_0003_bor_tangan` | `/barang/:id` | Semua |
| 5 | Tambah/Edit Barang | `form_tambah_barang_sistem_inventaris_workshop` | `/barang/baru`, `/barang/:id/edit` | Admin, Petugas |
| 6 | Barang Masuk | `barang_masuk_sistem_inventaris_workshop` | `/masuk` | Admin, Petugas |
| 7 | Barang Keluar | `barang_keluar_sistem_inventaris_workshop` | `/keluar` | Semua |
| 8 | Peminjaman | `peminjaman_pengembalian_sistem_inventaris_workshop` | `/peminjaman` | Semua |
| 9 | Scan QR | `scan_qr_catat_cepat_mobile` | `/scan` | Semua |
| 10 | Lokasi | `lokasi_penyimpanan_sistem_inventaris_workshop` | `/lokasi` | Semua (edit: Admin, Petugas) |
| 11 | Riwayat | `riwayat_transaksi_sistem_inventaris_workshop` | `/riwayat` | Semua (terbatas untuk Anggota) |
| 12 | Stock Opname | `stock_opname_sistem_inventaris_workshop` | `/opname`, `/opname/:id` | Admin, Petugas |
| 13 | Laporan | `laporan_sistem_inventaris_workshop` | `/laporan` | Admin, Petugas (sebagian) |
| 14 | Pengguna | `manajemen_pengguna_sistem_inventaris_workshop` | `/pengguna` | Admin |
| 15 | Pengaturan & Label QR | `pengaturan_cetak_label_qr_sistem_inventaris_workshop` | `/pengaturan` | Admin (label QR: + Petugas) |
| 16 | Notifikasi & Profil | `notifikasi_profil_sistem_inventaris_workshop` | `/notifikasi`, `/profil` | Semua |

## 6. State dan Umpan Balik

Setiap halaman dan form wajib punya:

| State | Perilaku |
|---|---|
| Memuat | Skeleton, bukan spinner layar penuh |
| Kosong | Ilustrasi, teks jelas, tombol tindakan |
| Galat | Pesan jelas + tombol "Coba lagi" |
| Sukses | Toast + langkah berikutnya ("Catat lagi", "Lihat di riwayat") |
| Offline | Banner; data form yang sudah diisi tidak hilang |
| Validasi | Inline, spesifik (mis. "Stok hanya tersisa 8 lembar") |
| Konfirmasi | Simpan transaksi, finalisasi opname, nonaktifkan pengguna, keluar halaman dengan data belum tersimpan |

## 7. Pedoman Teks (Microcopy)

- Bahasa Indonesia, singkat, sopan, aktif.
- Tombol berupa kata kerja: "Simpan transaksi", "Catat keluar", "Terima kembali".
- Galat menjelaskan **apa** dan **cara memperbaiki**: "Jumlah melebihi stok. Sisa 5 pcs."
- Waktu relatif untuk aktivitas ("5 menit lalu"), waktu lengkap di tooltip/detail.
- Angka: pemisah ribuan titik, desimal koma (`1.250,5 m`).

## 8. Responsif dan Aksesibilitas

- Breakpoint 360, 640, 1024, 1280. Tidak boleh ada scroll horizontal pada halaman; tabel lebar menjadi kartu di mobile atau dibungkus kontainer `overflow-x-auto`.
- Area sentuh ≥ 44×44 px; aksi utama di bagian bawah layar mobile.
- Kontras WCAG AA (≥ 4.5:1); status dengan ikon + teks.
- Navigasi papan ketik penuh, fokus terlihat, `aria-label` pada ikon, `alt` pada foto barang, landmark semantik.
- Teks dapat diperbesar tanpa merusak tata letak.

## 9. Celah dan Perbaikan pada Hasil Stitch

Hasil pemeriksaan kode HTML Stitch:

| # | Temuan | Tindakan saat implementasi |
|---|---|---|
| 1 | Hanya layar **Scan QR** yang didesain mobile (punya bottom nav). Layar lain memakai sidebar `w-64` yang tidak disembunyikan di mobile | Terapkan pola navigasi bagian 3 pada layout global; buat tampilan mobile semua layar (tabel → kartu) |
| 2 | **Pengaturan** baru memuat cetak label QR, format kode, stok minimum, durasi pinjam | Tambahkan: kategori, satuan, jenis keperluan, proyek, preferensi tampilan, cadangan data |
| 3 | **Form koreksi** belum punya layar; hanya tombol "Buat Koreksi" | Rancang modal koreksi: transaksi asal (read-only), jumlah/arah, alasan wajib |
| 4 | Gambar masih tautan ke `googleusercontent.com` (±11 gambar) | Ganti dengan foto dummy lokal / ikon placeholder |
| 5 | HTML statis dengan Tailwind CDN, data dummy | Bangun ulang sebagai komponen React; ambil data dari API |
| 6 | Layar belum menampilkan beberapa state (galat, offline, kosong) | Tambahkan sesuai bagian 6 |
| 7 | Belum ada layar **Peran ditolak** (akses terlarang) dan **404** | Tambahkan halaman sederhana |

## 10. Daftar Periksa Desain Sebelum Rilis

- [ ] Semua layar bisa dipakai di 360 px tanpa scroll horizontal
- [ ] Mode terang dan gelap konsisten
- [ ] Setiap status berwujud ikon + teks
- [ ] Semua form punya validasi inline dan state memuat/galat/sukses
- [ ] Alur scan → catat keluar ≤ 5 ketukan
- [ ] Tidak ada tombol hapus pada riwayat transaksi
- [ ] Teks seluruhnya Bahasa Indonesia
