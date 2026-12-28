# API — BengkelKit

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **Gaya** | REST + JSON, prefiks `/api/v1` |
| **Terkait** | [SRS.md](SRS.md), [DATABASE.md](DATABASE.md) |

Peran: **A** = Admin, **P** = Petugas, **G** = Anggota. Tanda `*` berarti dengan batasan (dijelaskan di kolom catatan).

---

## 1. Konvensi

- **Autentikasi:** header `Authorization: Bearer <accessToken>`. Access token berumur ±15 menit; refresh token (cookie `httpOnly`, `Secure`, `SameSite=Strict`) berumur ±7 hari.
- **Format waktu:** ISO 8601 UTC (`2026-12-15T07:30:00Z`).
- **Jumlah:** string desimal atau angka (maks. 3 desimal).
- **Paginasi:** `?page=1&pageSize=20` → respons `{ data: [], meta: { page, pageSize, total, totalPages } }`.
- **Urutan:** `?sort=name` atau `?sort=-createdAt`.
- **Pencarian:** `?q=bor`.
- **Validasi:** semua input divalidasi dengan skema (Zod); galat 422.

### Format galat

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Stok hanya tersisa 8 lembar.",
    "details": { "itemId": 14, "available": "8.000" }
  }
}
```

| HTTP | Arti | Contoh `code` |
|---|---|---|
| 400 | Permintaan tidak valid | `BAD_REQUEST` |
| 401 | Belum login/token kedaluwarsa | `UNAUTHORIZED` |
| 403 | Peran tidak berhak | `FORBIDDEN` |
| 404 | Tidak ditemukan | `NOT_FOUND` |
| 409 | Konflik | `CODE_TAKEN`, `ITEM_ON_LOAN`, `LOCATION_NOT_EMPTY` |
| 422 | Validasi gagal | `VALIDATION_ERROR`, `INSUFFICIENT_STOCK` |
| 429 | Terlalu banyak percobaan | `RATE_LIMITED` |
| 500 | Galat server | `INTERNAL` |

**Tidak ada** endpoint `PUT`/`PATCH`/`DELETE` untuk `/transactions` (BR-01).

---

## 2. Autentikasi

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| POST | `/auth/login` | publik | Body `{ identifier, password }` → `{ accessToken, user }` + cookie refresh. Dibatasi laju |
| POST | `/auth/refresh` | publik (cookie) | Tukar refresh token → access token baru (rotasi refresh token) |
| POST | `/auth/logout` | semua | Cabut refresh token |
| GET | `/auth/me` | semua | Profil pengguna login |
| PATCH | `/auth/me` | semua | Ubah nama, avatar, tema |
| POST | `/auth/change-password` | semua | `{ currentPassword, newPassword }` |

## 3. Pengguna

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/users` | A (P: daftar ringkas untuk pemilih) | Filter `role`, `isActive`, `q` |
| POST | `/users` | A | Buat pengguna |
| GET | `/users/:id` | A | Detail + log aktivitas |
| PATCH | `/users/:id` | A | Ubah nama, email, peran |
| POST | `/users/:id/deactivate` | A | Nonaktifkan |
| POST | `/users/:id/activate` | A | Aktifkan |
| POST | `/users/:id/reset-password` | A | Buat password sementara |

## 4. Master Data

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET/POST | `/categories` | semua / A | Daftar / tambah kategori (`name`, `codePrefix`) |
| PATCH | `/categories/:id` | A | Ubah (prefiks tak boleh diganti jika sudah dipakai) |
| GET/POST | `/units` | semua / A | Satuan |
| GET/POST | `/projects` | semua / A,P | Proyek |
| PATCH | `/projects/:id` | A | Aktif/nonaktif, nama |
| GET/PATCH | `/settings` | A | Pengaturan (`default_min_stock`, `loan_days`, `code_format`, …) |

## 5. Lokasi

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/locations` | semua | Pohon lengkap (`?flat=true` untuk daftar datar) dengan jumlah jenis barang |
| POST | `/locations` | A, P | `{ name, code, parentId, note }` |
| GET | `/locations/:id` | semua | Detail + isi (barang dan jumlah) |
| PATCH | `/locations/:id` | A, P | Ubah |
| POST | `/locations/:id/deactivate` | A | Tolak `409 LOCATION_NOT_EMPTY` bila masih ada stok/sub-lokasi aktif |
| GET | `/locations/:id/qr` | A, P | PNG (`?format=svg` untuk SVG, `?download=1` untuk unduhan). Isi QR: `LOC:<kode jalur>` |

Catatan Fase 1: pada `POST /locations`, `code` hanyalah **segmen** (mis. `K3`); server menyusun kode jalur penuh dari kode induk (`RAK-A/L2/K3`). Kode, induk, dan jalur tidak dapat diubah lewat `PATCH`.

## 6. Barang

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/items` | semua | Filter: `q`, `categoryId`, `kind`, `locationId`, `stockStatus` (`AMAN\|MENIPIS\|HABIS`), `loanStatus` (`TERSEDIA\|DIPINJAM\|TERLAMBAT`), `isActive` |
| POST | `/items` | A, P | Buat barang (+ `initialStock`, `locationId` → transaksi `OPENING`) |
| GET | `/items/:id` | semua | Detail + stok per lokasi + status pinjaman |
| PATCH | `/items/:id` | A, P | Ubah data. **Field stok ditolak** (BR-04) |
| POST | `/items/:id/deactivate` | A | Nonaktifkan |
| GET | `/items/:id/history` | semua* | Timeline transaksi barang (G: hanya miliknya) |
| GET | `/items/check-code?code=ELK-0012` | A, P | `{ available: boolean }` |
| POST | `/items/:id/photo` | A, P | Unggah foto (`multipart/form-data`) |
| GET | `/items/:id/qr` | A, P | Gambar QR (PNG/SVG), isi `ITM:<kode>` |
| POST | `/items/import` | A | Impor CSV (fase lanjut) |

**Contoh `POST /items`**

```json
{
  "name": "Amplas grit 120",
  "categoryId": 4,
  "unitId": 3,
  "kind": "CONSUMABLE",
  "minStock": 20,
  "defaultLocationId": 7,
  "initialStock": 50,
  "code": null
}
```

`code: null` → dibuat otomatis (`BHP-0014`).

## 7. Transaksi Stok

Semua endpoint di bawah berjalan **atomik** dalam satu transaksi database.

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| POST | `/transactions/in` | A, P | Barang masuk |
| POST | `/transactions/out` | A, P, G* | Barang keluar. G hanya atas nama sendiri |
| POST | `/transactions/move` | A, P | Pindah lokasi |
| POST | `/transactions/:id/correct` | A | Koreksi transaksi |
| GET | `/transactions` | semua* | Log global; G hanya miliknya |
| GET | `/transactions/:id` | semua* | Detail + baris + koreksi terkait |
| GET | `/transactions/export` | A, P | `?format=xlsx\|pdf\|csv` + filter yang sama dengan daftar |

**Filter `GET /transactions`:** `from`, `to`, `type`, `itemId`, `actorId`, `locationId`, `projectId`, `q`.

**Catatan implementasi Fase 2:**
- Semua perubahan stok lewat satu fungsi (`applyStockTransaction`); respons `POST` memuat `{ id, trxNo, type, occurredAt, lines[{itemId, locationId, delta, balanceAfter}], warnings[] }`. `warnings` berisi `BELOW_MIN_STOCK` / `OUT_OF_STOCK` bila stok ≤ minimum setelah barang keluar.
- Stok tidak cukup → `422 INSUFFICIENT_STOCK` (`details: { itemId, locationId, requested, available }`). Alat (`TOOL`) pada `/out` → `409 ITEM_IS_TOOL`; pada `/in` → `422`.
- `/out`: `purpose` wajib; `PROYEK` butuh `projectId` atau `projectNote`, `LAINNYA` butuh `projectNote`. Anggota dengan `actorId` orang lain → `403 FORBIDDEN`.
- `/move`: setiap baris input menjadi dua `TransactionLine` (−/+) dalam satu transaksi; `balanceAfter` kedua baris = total barang (tidak berubah).
- `/:id/correct`: hanya Admin; setiap baris harus berpasangan (barang, lokasi) dengan baris transaksi asal; `delta` bertanda, bukan nol; alasan minimal 5 karakter; tidak untuk `LOAN`/`RETURN`.
- Anggota: transaksi milik orang lain di `GET /transactions/:id` diperlakukan seperti tidak ada (`404`).
- `GET /transactions/export`: saat ini hanya `format=csv` (BOM UTF-8, maks. 20.000 transaksi); `xlsx`/`pdf` → `422`.
- `GET /items/:id/history?page&pageSize`: riwayat per barang dengan `balanceAfter`, terbaru dulu.
- `GET /users` (A, P): daftar ringkas pengguna aktif `{ id, name, role }` untuk pemilih pengambil. Pengelolaan pengguna lengkap menyusul di Fase 4.

**Contoh `POST /transactions/in`**

```json
{
  "occurredAt": "2026-12-15T07:30:00Z",
  "source": "PEMBELIAN",
  "referenceNo": "NOTA-8841",
  "note": "Kiriman toko A",
  "lines": [
    { "itemId": 14, "locationId": 7, "quantity": "50", "note": null },
    { "itemId": 21, "locationId": 3, "quantity": "120.5" }
  ]
}
```

**Contoh `POST /transactions/out`**

```json
{
  "actorId": 5,
  "purpose": "PROYEK",
  "projectId": 2,
  "projectNote": "Rak etalase klien B",
  "lines": [
    { "itemId": 1, "locationId": 3, "quantity": "24" }
  ]
}
```

**Respons sukses (201)**

```json
{
  "data": {
    "id": 981,
    "trxNo": "TRX-20261215-0007",
    "type": "OUT",
    "lines": [
      { "itemId": 1, "locationId": 3, "delta": "-24.000", "balanceAfter": "216.000" }
    ],
    "warnings": [
      { "code": "BELOW_MIN_STOCK", "itemId": 1, "message": "Stok di bawah minimum (100)." }
    ]
  }
}
```

**Galat khas:** `422 INSUFFICIENT_STOCK`, `409 ITEM_IS_TOOL` (gunakan alur pinjam), `403 FORBIDDEN` (G atas nama orang lain).

**Contoh `POST /transactions/:id/correct`**

```json
{
  "reason": "Salah input jumlah, seharusnya 20 bukan 24",
  "lines": [
    { "itemId": 1, "locationId": 3, "delta": "4" }
  ]
}
```

Membuat transaksi `ADJUST` dengan `correctsId = :id`. Transaksi asal tidak berubah; respons detailnya menyertakan `correctedBy: [..]`.

## 8. Peminjaman

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/loans` | semua* | `?status=ACTIVE\|OVERDUE\|RETURNED`, `borrowerId`, `itemId`. G hanya miliknya |
| POST | `/loans` | A, P, G* | Pinjam: `{ itemId, borrowerId, purpose, borrowedAt, dueAt, conditionOut, noteOut }`. Menolak `409 ITEM_ON_LOAN` jika masih dipinjam |
| POST | `/loans/:id/return` | A, P | `{ conditionIn, noteIn, locationId }`. Jika `RUSAK` → kondisi barang diperbarui + notifikasi Admin |
| POST | `/loans/:id/remind` | A, P | Kirim pengingat ke peminjam |
| POST | `/loans/:id/photos` | A, P, G* | Unggah foto kondisi (`kind=out\|in`) |

## 9. Scan

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/scan/resolve?code=ITM:ELK-0012` | semua | Mengurai kode. Respons `{ type: "ITEM", item: {...}, allowedActions: ["OUT","IN","LOAN"] }` atau `{ type: "LOCATION", location: {...} }`. Kode tak dikenal → `404 NOT_FOUND`. Kode polos (input manual) dicoba sebagai barang lalu lokasi. Fase 2: `allowedActions` ∈ `OUT`, `IN`, `MOVE`, `DETAIL`; `LOAN`/`RETURN` menyusul di Fase 3 |

`allowedActions` bergantung pada jenis barang, status pinjam, stok, dan peran pemanggil.

## 10. Stock Opname

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/opnames` | A, P | Daftar sesi |
| POST | `/opnames` | A, P | `{ name, date, scope, scopeRefId }` → membuat snapshot stok sistem |
| GET | `/opnames/:id` | A, P | Detail + baris |
| PATCH | `/opnames/:id/lines/:lineId` | A, P | `{ countedQty, reason }` (hanya saat status `DRAFT/COUNTING`) |
| POST | `/opnames/:id/submit` | A, P | Ajukan ke peninjauan (`REVIEW`) |
| POST | `/opnames/:id/finalize` | A | Buat transaksi `ADJUST` otomatis untuk tiap selisih, status `FINAL` |
| GET | `/opnames/:id/report` | A, P | Unduh laporan (`?format=pdf\|xlsx`) |

## 11. Dashboard, Laporan, Notifikasi

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/dashboard/summary` | semua* | Kartu: total jenis barang, menipis, dipinjam, transaksi hari ini. G: ringkasan pribadi |
| GET | `/dashboard/alerts` | A, P | Stok menipis/habis + pinjaman terlambat |
| GET | `/dashboard/flow?range=7d\|30d` | A, P | Deret waktu masuk vs keluar |
| GET | `/dashboard/top-items?range=30d` | A, P | Top 5 barang keluar |
| GET | `/reports/:type` | A, P* | `type`: `stock-summary`, `low-stock`, `mutation`, `movers`, `activity`, `loans`, `opname`. Filter tanggal; `?format=json\|xlsx\|pdf\|csv` |
| GET | `/notifications` | semua | Milik sendiri; `?unread=true` |
| POST | `/notifications/:id/read` | semua | Tandai dibaca |
| POST | `/notifications/read-all` | semua | Tandai semua dibaca |

## 12. Label QR

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| POST | `/labels/preview` | A, P | `{ targets: [{type, id}], size, fields }` → pratinjau gambar |
| POST | `/labels/pdf` | A, P | Menghasilkan PDF siap cetak (ukuran kecil/sedang/lembar A4) |

## 13. Cadangan

| Metode | Path | Peran | Keterangan |
|---|---|---|---|
| GET | `/admin/export-all` | A | Ekspor seluruh data (zip CSV/JSON) |

---

## 14. Pekerjaan Terjadwal (Cron)

| Jadwal | Pekerjaan |
|---|---|
| Setiap hari 07:00 WIB | Buat notifikasi pinjaman yang jatuh tempo hari itu / terlambat |
| Setiap hari 07:00 WIB | Periksa stok menipis/habis yang belum dinotifikasi |
| Setiap hari 01:00 WIB | Skrip rekonsiliasi: `SUM(delta)` vs `StockLevel` per barang/lokasi; catat ke `AuditLog` bila selisih |
| Setiap hari 02:00 WIB | Cadangan database |

## 15. Matriks Izin Ringkas

| Sumber daya | A | P | G |
|---|:-:|:-:|:-:|
| items: baca | ✓ | ✓ | ✓ |
| items: tulis | ✓ | ✓ | ✗ |
| locations: tulis | ✓ | ✓ | ✗ |
| transactions: in / move | ✓ | ✓ | ✗ |
| transactions: out | ✓ | ✓ | ✓ (diri sendiri) |
| transactions: correct | ✓ | ✗ | ✗ |
| transactions: baca | semua | semua | miliknya |
| loans: pinjam | ✓ | ✓ | ✓ (diri sendiri) |
| loans: terima kembali | ✓ | ✓ | ✗ |
| opnames: hitung | ✓ | ✓ | ✗ |
| opnames: finalisasi | ✓ | ✗ | ✗ |
| users, settings, categories | ✓ | ✗ | ✗ |
