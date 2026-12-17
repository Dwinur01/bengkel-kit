---
name: "BengkelKit — Sistem Inventaris Workshop"
description: "Sistem desain fungsional dan tegas untuk aplikasi inventaris workshop responsif dengan fokus keterbacaan, kecepatan pencatatan, dan kejelasan status."
---

## Overview

BengkelKit dirancang sebagai alat kerja profesional untuk operasional workshop sehari-hari—bersih, tegas, dan cepat dipindai tanpa elemen dekoratif yang mengganggu. Menggabungkan estetika **Corporate / Modern** yang terstruktur dengan sentuhan hangat khas workshop melalui aksen oranye teknis (`#EA580C`), sistem ini memprioritaskan keterbacaan data stok, kejelasan status barang, serta alur pencatatan cepat di desktop maupun ponsel.

- **Target Pengguna:** Admin (pengelola sistem), Petugas Gudang (pencatat transaksi & stock opname), dan Anggota/Teknisi (pencari & peminjam barang).
- **Gaya Desain:** Utilitarian modern dengan hierarki tipografi yang jelas, angka tabular sejajar, border tipis 1px, dan kontras tinggi sesuai standar WCAG AA.

## Colors

Palet warna berpusat pada oranye tegas sebagai warna aksi utama, dipadukan dengan skala abu-abu slate untuk struktur antarmuka yang netral dan warna semantik yang hanya digunakan untuk status stok dan peminjaman.

- **Primary (`#EA580C`):** Aksi utama, tombol primer, dan penanda menu aktif.
- **Neutral Slate:** Latar halaman `#F8FAFC` (terang) dan `#0B1220` (gelap), kartu `#FFFFFF` / `#1E293B`, border `#E2E8F0` / `#334155`, serta teks `#0F172A`, `#475569`, `#94A3B8`.
- **Status Stok & Pinjaman:** Hijau (`#16A34A`) untuk Aman/Dikembalikan, Kuning (`#EAB308`) untuk Menipis, Merah (`#DC2626`) untuk Habis/Terlambat, Biru (`#2563EB`) untuk Dipinjam, dan Abu-abu (`#64748B`) untuk Info. Status selalu disertai ikon dan label teks agar tidak bergantung pada warna saja.

```yaml
colors:
  primary: "#EA580C"
  on-primary: "#0F172A"
  primary-soft: "#FFEDE7"
  on-primary-soft: "#7F2B00"
  secondary: "#475569"
  on-secondary: "#FFFFFF"
  success: "#16A34A"
  on-success: "#272727"
  success-soft: "#DCFCE7"
  on-success-soft: "#14532D"
  warning: "#EAB308"
  on-warning: "#0F172A"
  warning-soft: "#FEF9C3"
  on-warning-soft: "#713F12"
  error: "#DC2626"
  on-error: "#FFFFFF"
  error-soft: "#FEE2E2"
  on-error-soft: "#7F1D1D"
  info: "#2563EB"
  on-info: "#FFFFFF"
  info-soft: "#DBEAFE"
  on-info-soft: "#1E3A8A"
  muted-info: "#64748B"
  on-muted-info: "#FFFFFF"
  light:
    background: "#F8FAFC"
    on-background: "#0F172A"
    surface: "#FFFFFF"
    on-surface: "#0F172A"
    surface-variant: "#F1F5F9"
    on-surface-variant: "#475569"
    outline: "#E2E8F0"
    outline-strong: "#CBD5E1"
  dark:
    background: "#0B1220"
    on-background: "#F8FAFC"
    surface: "#1E293B"
    on-surface: "#F8FAFC"
    surface-variant: "#0F172A"
    on-surface-variant: "#94A3B8"
    outline: "#334155"
    outline-strong: "#475569"
```

## Typography

Antarmuka menggunakan **Plus Jakarta Sans** untuk judul dan teks fungsional karena keterbacaannya yang tinggi di layar desktop maupun mobile. **JetBrains Mono** digunakan khusus untuk kode barang (`MEK-0001`), kode lokasi (`RAK-A/L2/K3`), nomor transaksi, dan angka stok dengan fitur `tabular-nums` agar kolom tabel sejajar rapi.

Icons: Lucide

```yaml
typography:
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

Tata letak menggunakan **Fluid Grid** yang beradaptasi di breakpoint `360px`, `640px`, `1024px`, dan `1280px`. Jarak berbasis kelipatan `4px` menjaga ritme visual tetap konsisten antara komponen rapat (tabel, badge) dan ruang antar kartu. Di mobile, area sentuh interaktif minimal `44x44px` dengan aksi utama berada di jangkauan ibu jari.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarki visual dibangun melalui perbedaan latar permukaan (`background` `#F8FAFC` vs `surface` `#FFFFFF`) dan border tipis `1px` (`#E2E8F0` di mode terang, `#334155` di mode gelap). Bayangan digunakan sangat tipis hanya untuk kartu interaktif, dropdown, bottom sheet, dan modal agar antarmuka tetap terasa ringan dan teknis.

## Shapes

Sudut membulat tegas menjaga kesan alat kerja modern: `8px` untuk tombol, input, dan kontrol standar, serta `12px` untuk kartu dan panel kontainer. Badge dan chip menggunakan bentuk pill (`9999px`) atau `6px` agar mudah dibedakan dari tombol aksi.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transisi berlangsung cepat (`150ms–200ms`) dan fungsional untuk memberi umpan balik langsung pada perubahan status, skeleton loading, kemunculan toast, dan bottom sheet pemindai QR. Semua animasi hanya memodifikasi `transform`, `opacity`, atau warna, serta menghormati `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Nada bicara:** Singkat, jelas, sopan, dan langsung pada tindakan dalam Bahasa Indonesia (contoh: *"Stok hanya tersisa 5 pcs"*, bukan *"Maaf, sepertinya stok tidak mencukupi"*).
- **Kapitalisasi:** Sentence case untuk judul, label, dan tombol (*"Catat Barang Keluar"*, *"Simpan Transaksi"*).
- **Terminologi:** Konsisten menggunakan *Barang*, *Alat Pinjaman*, *Barang Habis Pakai*, *Lokasi*, *Riwayat*, *Stock Opname*, dan *Koreksi*.
- **Angka & Waktu:** Gunakan `tabular-nums` untuk stok dan angka metrik, serta format waktu relatif yang jelas (*"5 menit lalu"*, *"10 Des 2026"*).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
