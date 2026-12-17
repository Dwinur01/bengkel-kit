# DATABASE — BengkelKit

| | |
|---|---|
| **Versi** | 1.0 (Draft) |
| **Tanggal** | 15 Desember 2026 |
| **DBMS / ORM** | MySQL 8 / Prisma |
| **Terkait** | [SRS.md](SRS.md), [API.md](API.md) |

---

## 1. Prinsip Desain Data

1. **Transaksi adalah sumber kebenaran.** Setiap perubahan stok berupa baris transaksi yang tidak pernah diubah atau dihapus.
2. **Stok per lokasi** disimpan di tabel `StockLevel` sebagai ringkasan yang selalu diperbarui **dalam transaksi database yang sama** dengan baris transaksinya. Stok total barang = jumlah semua lokasinya.
3. **Koreksi = baris baru.** Penanda "Telah dikoreksi" diturunkan dari ada-tidaknya transaksi `ADJUST` yang menaut (`correctsId`), tidak disimpan sebagai kolom yang diubah.
4. **Soft-disable.** Pengguna, barang, dan lokasi dinonaktifkan (`isActive = false`), tidak dihapus.
5. **Waktu UTC**, ditampilkan WIB di aplikasi.
6. **Jumlah** memakai `DECIMAL(12,3)` untuk mendukung meter/kg/liter.

## 2. Diagram Relasi (ERD)

```mermaid
erDiagram
  User ||--o{ Transaction : "createdBy"
  User ||--o{ Transaction : "actor"
  User ||--o{ Loan : "borrower"
  User ||--o{ Notification : "receives"
  Category ||--o{ Item : has
  Unit ||--o{ Item : measures
  Location ||--o{ Location : parent
  Location ||--o{ StockLevel : holds
  Item ||--o{ StockLevel : "stored as"
  Item ||--o{ TransactionLine : moves
  Location ||--o{ TransactionLine : at
  Transaction ||--|{ TransactionLine : contains
  Transaction ||--o| Transaction : corrects
  Project ||--o{ Transaction : "used for"
  Item ||--o{ Loan : lent
  Transaction ||--o| Loan : "out"
  Transaction ||--o| Loan : "return"
  OpnameSession ||--|{ OpnameLine : counts
  Item ||--o{ OpnameLine : of
```

## 3. Skema Prisma

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

// ───────── Enum ─────────
enum Role          { ADMIN PETUGAS ANGGOTA }
enum ItemKind      { CONSUMABLE TOOL }
enum ItemCondition { BAIK PERLU_SERVIS RUSAK }
enum TrxType       { OPENING IN OUT LOAN RETURN MOVE ADJUST }
enum Purpose       { PROYEK PERBAIKAN HARIAN LAINNYA }
enum InSource      { PEMBELIAN KIRIMAN PENGEMBALIAN_PROYEK HIBAH LAINNYA }
enum OpnameStatus  { DRAFT COUNTING REVIEW FINAL }
enum OpnameScope   { ALL LOCATION CATEGORY }
enum NotifType     { STOK_MENIPIS STOK_HABIS PINJAMAN_JATUH_TEMPO PINJAMAN_TERLAMBAT ALAT_RUSAK SELISIH_OPNAME INFO }

// ───────── Pengguna ─────────
model User {
  id           Int       @id @default(autoincrement())
  name         String    @db.VarChar(120)
  email        String    @unique @db.VarChar(160)
  username     String?   @unique @db.VarChar(60)
  passwordHash String    @db.VarChar(255)
  role         Role      @default(ANGGOTA)
  isActive     Boolean   @default(true)
  avatarUrl    String?   @db.VarChar(255)
  theme        String    @default("system") @db.VarChar(10)
  lastLoginAt  DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  refreshTokens RefreshToken[]
  createdTrx    Transaction[]  @relation("TrxCreatedBy")
  actedTrx      Transaction[]  @relation("TrxActor")
  loans         Loan[]         @relation("LoanBorrower")
  notifications Notification[]
  auditLogs     AuditLog[]
}

model RefreshToken {
  id        Int      @id @default(autoincrement())
  userId    Int
  tokenHash String   @unique @db.VarChar(128)
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id])
  @@index([userId])
}

// ───────── Master data ─────────
model Category {
  id         Int    @id @default(autoincrement())
  name       String @unique @db.VarChar(80)
  codePrefix String @unique @db.VarChar(6)   // ELK, MEK, ALT, BHP, K3
  lastSeq    Int    @default(0)              // penomoran kode barang
  items      Item[]
}

model Unit {
  id    Int    @id @default(autoincrement())
  name  String @unique @db.VarChar(30)        // pcs, set, meter, kg, liter
  items Item[]
}

model Project {
  id       Int           @id @default(autoincrement())
  name     String        @unique @db.VarChar(120)
  isActive Boolean       @default(true)
  trx      Transaction[]
}

model Location {
  id        Int      @id @default(autoincrement())
  code      String   @unique @db.VarChar(40)  // RAK-A/L2/K3 (jalur penuh)
  name      String   @db.VarChar(80)
  parentId  Int?
  note      String?  @db.VarChar(255)
  capacity  Int?
  isActive  Boolean  @default(true)
  parent    Location?  @relation("LocationTree", fields: [parentId], references: [id])
  children  Location[] @relation("LocationTree")
  stocks    StockLevel[]
  lines     TransactionLine[]
  items     Item[]   @relation("ItemDefaultLocation")
  @@index([parentId])
}

model Item {
  id                Int           @id @default(autoincrement())
  code              String        @unique @db.VarChar(30)   // ELK-0012
  name              String        @db.VarChar(160)
  categoryId        Int
  unitId            Int
  kind              ItemKind      @default(CONSUMABLE)
  description       String?       @db.Text
  minStock          Decimal       @default(0) @db.Decimal(12, 3)
  price             Decimal?      @db.Decimal(14, 2)
  supplier          String?       @db.VarChar(120)
  condition         ItemCondition @default(BAIK)            // relevan untuk TOOL
  photoUrl          String?       @db.VarChar(255)
  defaultLocationId Int?
  isActive          Boolean       @default(true)
  createdAt         DateTime      @default(now())
  updatedAt         DateTime      @updatedAt

  category        Category        @relation(fields: [categoryId], references: [id])
  unit            Unit            @relation(fields: [unitId], references: [id])
  defaultLocation Location?       @relation("ItemDefaultLocation", fields: [defaultLocationId], references: [id])
  stocks          StockLevel[]
  lines           TransactionLine[]
  loans           Loan[]
  opnameLines     OpnameLine[]

  @@index([name])
  @@index([categoryId])
  @@fulltext([name, description])
}

// ───────── Stok per lokasi (ringkasan, selalu diperbarui bersama transaksi) ─────────
model StockLevel {
  id         Int      @id @default(autoincrement())
  itemId     Int
  locationId Int
  quantity   Decimal  @default(0) @db.Decimal(12, 3)
  updatedAt  DateTime @updatedAt
  item       Item     @relation(fields: [itemId], references: [id])
  location   Location @relation(fields: [locationId], references: [id])
  @@unique([itemId, locationId])
  @@index([locationId])
}

// ───────── Transaksi (IMMUTABLE) ─────────
model Transaction {
  id           Int       @id @default(autoincrement())
  trxNo        String    @unique @db.VarChar(24)   // TRX-20261215-0001
  type         TrxType
  occurredAt   DateTime                              // waktu kejadian (default: sekarang)
  createdAt    DateTime  @default(now())             // waktu dicatat
  createdById  Int                                   // pencatat
  actorId      Int?                                  // pengambil/peminjam
  purpose      Purpose?
  projectId    Int?
  projectNote  String?   @db.VarChar(200)
  source       InSource?
  referenceNo  String?   @db.VarChar(60)
  note         String?   @db.VarChar(500)
  reason       String?   @db.VarChar(500)            // wajib untuk ADJUST
  correctsId   Int?                                  // transaksi yang dikoreksi
  opnameId     Int?                                  // jika berasal dari stock opname

  createdBy  User         @relation("TrxCreatedBy", fields: [createdById], references: [id])
  actor      User?        @relation("TrxActor", fields: [actorId], references: [id])
  project    Project?     @relation(fields: [projectId], references: [id])
  corrects   Transaction? @relation("TrxCorrection", fields: [correctsId], references: [id])
  correctedBy Transaction[] @relation("TrxCorrection")
  opname     OpnameSession? @relation(fields: [opnameId], references: [id])
  lines      TransactionLine[]
  loanOut    Loan?        @relation("LoanOut")
  loanReturn Loan?        @relation("LoanReturn")

  @@index([type, occurredAt])
  @@index([actorId, occurredAt])
  @@index([projectId])
  @@index([correctsId])
}

model TransactionLine {
  id            Int      @id @default(autoincrement())
  transactionId Int
  itemId        Int
  locationId    Int                                    // lokasi yang terpengaruh
  delta         Decimal  @db.Decimal(12, 3)            // + masuk, − keluar (MOVE = 2 baris)
  balanceAfter  Decimal  @db.Decimal(12, 3)            // saldo TOTAL barang setelah baris ini
  note          String?  @db.VarChar(255)
  transaction   Transaction @relation(fields: [transactionId], references: [id])
  item          Item        @relation(fields: [itemId], references: [id])
  location      Location    @relation(fields: [locationId], references: [id])
  @@index([transactionId])
  @@index([itemId, id])
  @@index([locationId])
}

// ───────── Pinjaman alat ─────────
model Loan {
  id              Int       @id @default(autoincrement())
  itemId          Int
  borrowerId      Int
  trxOutId        Int       @unique
  trxReturnId     Int?      @unique
  borrowedAt      DateTime
  dueAt           DateTime
  returnedAt      DateTime?
  conditionOut    ItemCondition @default(BAIK)
  conditionIn     ItemCondition?
  noteOut         String?   @db.VarChar(255)
  noteIn          String?   @db.VarChar(255)
  photoOutUrl     String?   @db.VarChar(255)
  photoInUrl      String?   @db.VarChar(255)
  // status: ACTIVE jika returnedAt null; TERLAMBAT = ACTIVE dan dueAt < now() (dihitung)

  item       Item        @relation(fields: [itemId], references: [id])
  borrower   User        @relation("LoanBorrower", fields: [borrowerId], references: [id])
  trxOut     Transaction @relation("LoanOut", fields: [trxOutId], references: [id])
  trxReturn  Transaction? @relation("LoanReturn", fields: [trxReturnId], references: [id])

  @@index([itemId, returnedAt])
  @@index([borrowerId, returnedAt])
  @@index([dueAt])
}

// ───────── Stock opname ─────────
model OpnameSession {
  id            Int          @id @default(autoincrement())
  name          String       @db.VarChar(120)
  date          DateTime
  scope         OpnameScope  @default(ALL)
  scopeRefId    Int?                              // id lokasi/kategori sesuai scope
  status        OpnameStatus @default(DRAFT)
  createdById   Int
  finalizedById Int?
  createdAt     DateTime     @default(now())
  finalizedAt   DateTime?
  lines         OpnameLine[]
  transactions  Transaction[]
}

model OpnameLine {
  id         Int      @id @default(autoincrement())
  sessionId  Int
  itemId     Int
  locationId Int
  systemQty  Decimal  @db.Decimal(12, 3)          // snapshot saat sesi dibuat
  countedQty Decimal? @db.Decimal(12, 3)
  reason     String?  @db.VarChar(255)
  session    OpnameSession @relation(fields: [sessionId], references: [id])
  item       Item          @relation(fields: [itemId], references: [id])
  @@unique([sessionId, itemId, locationId])
}

// ───────── Pendukung ─────────
model Notification {
  id        Int       @id @default(autoincrement())
  userId    Int
  type      NotifType
  title     String    @db.VarChar(160)
  body      String?   @db.VarChar(500)
  link      String?   @db.VarChar(200)
  readAt    DateTime?
  createdAt DateTime  @default(now())
  user      User      @relation(fields: [userId], references: [id])
  @@index([userId, readAt])
}

model AuditLog {
  id        Int      @id @default(autoincrement())
  userId    Int?
  action    String   @db.VarChar(60)     // LOGIN, ROLE_CHANGE, OPNAME_FINALIZE, ...
  entity    String?  @db.VarChar(40)
  entityId  Int?
  meta      Json?
  ip        String?  @db.VarChar(45)
  createdAt DateTime @default(now())
  user      User?    @relation(fields: [userId], references: [id])
  @@index([entity, entityId])
  @@index([createdAt])
}

model Attachment {
  id         Int      @id @default(autoincrement())
  entityType String   @db.VarChar(30)    // ITEM, TRANSACTION, LOAN
  entityId   Int
  url        String   @db.VarChar(255)
  kind       String   @db.VarChar(20)    // MANUAL, FOTO, NOTA
  createdAt  DateTime @default(now())
  @@index([entityType, entityId])
}

model Setting {
  key   String @id @db.VarChar(60)       // default_min_stock, loan_days, code_format, ...
  value String @db.VarChar(255)
}

model DailyCounter {
  key   String @id @db.VarChar(20)       // 20261215
  value Int    @default(0)               // untuk nomor TRX harian
}
```

## 4. Aturan Integritas

### 4.1 Memblokir ubah/hapus transaksi (BR-01)

Tambahkan lewat migrasi SQL manual (`prisma migrate dev --create-only`, lalu edit):

```sql
DELIMITER $$

CREATE TRIGGER trg_trx_no_update BEFORE UPDATE ON `Transaction`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transaksi tidak dapat diubah';
END$$

CREATE TRIGGER trg_trx_no_delete BEFORE DELETE ON `Transaction`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transaksi tidak dapat dihapus';
END$$

CREATE TRIGGER trg_line_no_update BEFORE UPDATE ON `TransactionLine`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baris transaksi tidak dapat diubah';
END$$

CREATE TRIGGER trg_line_no_delete BEFORE DELETE ON `TransactionLine`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baris transaksi tidak dapat dihapus';
END$$

DELIMITER ;
```

Catatan: akun database yang dipakai aplikasi sebaiknya **tidak memiliki hak** `UPDATE`/`DELETE` pada kedua tabel tersebut sebagai lapisan kedua.

### 4.2 Stok tidak boleh negatif (BR-03)

Tambahkan `CHECK` pada `StockLevel`:

```sql
ALTER TABLE `StockLevel` ADD CONSTRAINT chk_stock_nonneg CHECK (`quantity` >= 0);
```

### 4.3 Pengurangan stok atomik (BR-03, OUT-04)

Di dalam transaksi database (`prisma.$transaction`), kurangi stok dengan pembaruan bersyarat. Jika tidak ada baris terpengaruh, batalkan seluruh transaksi.

```ts
const affected = await tx.$executeRaw`
  UPDATE StockLevel
     SET quantity = quantity - ${qty}
   WHERE itemId = ${itemId}
     AND locationId = ${locationId}
     AND quantity >= ${qty}`;
if (affected === 0) throw new InsufficientStockError(itemId, locationId);
```

### 4.4 Urutan operasi satu transaksi stok

1. Mulai `prisma.$transaction` (isolasi `READ COMMITTED` atau lebih tinggi).
2. Buat nomor transaksi: `INSERT ... ON DUPLICATE KEY UPDATE value = value + 1` pada `DailyCounter`, lalu baca nilainya.
3. Buat `Transaction` (header).
4. Untuk tiap baris: perbarui `StockLevel` (tambah memakai *upsert*; kurang memakai pembaruan bersyarat 4.3), hitung `balanceAfter` (total barang), buat `TransactionLine`.
5. Untuk `LOAN`/`RETURN`: buat/perbarui `Loan`. Untuk `OUT` alat pinjaman, tolak dan arahkan ke alur pinjam.
6. Setelah commit: buat notifikasi bila stok ≤ `minStock` (di luar transaksi agar kegagalan notifikasi tidak membatalkan pencatatan).

### 4.5 Penomoran kode barang

Dalam transaksi: `UPDATE Category SET lastSeq = lastSeq + 1 WHERE id = ?`, baca `lastSeq`, bentuk `PREFIKS-` + angka 4 digit berisi nol di depan.

## 5. Query Turunan Penting

**Stok total dan status per barang**

```sql
SELECT i.id, i.code, i.name,
       COALESCE(SUM(s.quantity), 0) AS total,
       CASE WHEN COALESCE(SUM(s.quantity),0) = 0 THEN 'HABIS'
            WHEN COALESCE(SUM(s.quantity),0) <= i.minStock THEN 'MENIPIS'
            ELSE 'AMAN' END AS status
FROM Item i
LEFT JOIN StockLevel s ON s.itemId = i.id
WHERE i.isActive = 1
GROUP BY i.id;
```

**Pinjaman terlambat**

```sql
SELECT * FROM Loan WHERE returnedAt IS NULL AND dueAt < UTC_TIMESTAMP();
```

**"Telah dikoreksi"**

```sql
SELECT t.id, EXISTS(SELECT 1 FROM `Transaction` c WHERE c.correctsId = t.id) AS corrected
FROM `Transaction` t;
```

**Rekonsiliasi (uji integritas):** untuk setiap `(itemId, locationId)`, `SUM(TransactionLine.delta)` harus sama dengan `StockLevel.quantity`. Jadikan ini skrip pemeriksaan harian dan uji otomatis.

## 6. Data Awal (Seed)

- Satu pengguna **Admin** (email dan password dari `.env`, wajib ganti saat pertama login).
- Kategori: Elektrikal (`ELK`), Mekanik (`MEK`), Alat Tangan (`ALT`), Bahan Habis Pakai (`BHP`), Keselamatan (`K3`).
- Satuan: pcs, set, lembar, meter, kg, liter, kotak.
- Lokasi contoh: `RAK-A` → `RAK-A/L2` → `RAK-A/L2/K3`, `RAK-C`.
- Data dummy opsional (mode pengembangan): sekitar 30 barang, 3 pengguna, transaksi 7 hari terakhir (barang contoh: `MEK-0001` Baut M8×30, `ELK-0007` Kabel NYA 1,5 mm, `ALT-0003` Bor Tangan, `BHP-0014` Amplas grit 120, `K3-0002` Sarung tangan kerja).

## 7. Catatan Desain Penting

- **Alat pinjaman = satu unit satu barang.** Jika ada 3 bor identik, buat 3 barang (`ALT-0003`, `ALT-0004`, `ALT-0005`) agar status pinjam dan kondisinya terlacak per unit. Ini menjaga aturan BR-06 sederhana.
- **Waktu `occurredAt` vs `createdAt`**: memungkinkan mencatat kejadian yang terjadi sebelumnya, namun jejak waktu pencatatan sebenarnya tetap utuh.
- **Skala**: dengan indeks di atas, desain ini memadai untuk puluhan ribu barang dan jutaan baris transaksi pada satu server MySQL biasa.
- **Cadangan**: `mysqldump` harian, simpan minimal 14 hari, uji pemulihan berkala.
