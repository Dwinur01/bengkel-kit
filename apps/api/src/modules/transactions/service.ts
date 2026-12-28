import { Prisma } from '@prisma/client';
import type {
  CorrectTransactionData,
  CreateInData,
  CreateMoveData,
  CreateOutData,
  ExportTransactionsQuery,
  ItemHistoryEntry,
  ListTransactionsQuery,
  Paginated,
  PaginatedItemHistory,
  Role,
  TransactionDetail,
  TransactionListEntry,
  TransactionResult,
  TrxType,
} from '@bengkelkit/shared';
import { toCsv } from '../../lib/csv.js';
import { formatQuantity, sumQuantities, toDecimal } from '../../lib/decimal.js';
import { formatWib, parseRangeEndExclusive, parseRangeStart } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import {
  InsufficientStockError,
  applyStockTransaction,
  type AppliedTransaction,
} from '../../lib/stock.js';
import { evaluateStock, type StockChange } from '../../lib/warnings.js';
import { toDetail, toListEntry, transactionInclude } from './mapper.js';

export interface Actor {
  id: number;
  role: Role;
}

const MAX_EXPORT_ROWS = 20_000;
const MAX_ATTEMPTS = 3;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/* ---------- Pembantu ---------- */

function resolveOccurredAt(value: string | undefined): Date {
  if (!value) return new Date();
  const date = new Date(value);
  if (date.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
    throw AppError.validation('Waktu transaksi tidak boleh di masa depan.', [
      { path: 'occurredAt', message: 'Waktu transaksi tidak boleh di masa depan' },
    ]);
  }
  return date;
}

function isRetryable(err: unknown): boolean {
  // P2034: transaksi dibatalkan karena konflik tulis atau deadlock (MySQL 1213).
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034';
}

/** Menjalankan satu transaksi stok: READ COMMITTED, ulangi bila deadlock, terjemahkan stok tidak cukup. */
async function runStockTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5_000,
        timeout: 15_000,
      });
    } catch (err) {
      if (err instanceof InsufficientStockError) throw await toInsufficientStockError(err);
      if (isRetryable(err) && attempt < MAX_ATTEMPTS) continue;
      throw err;
    }
  }
}

async function toInsufficientStockError(err: InsufficientStockError): Promise<AppError> {
  const [item, location] = await Promise.all([
    prisma.item.findUnique({
      where: { id: err.itemId },
      select: { name: true, unit: { select: { name: true } } },
    }),
    prisma.location.findUnique({ where: { id: err.locationId }, select: { code: true } }),
  ]);
  const available = formatQuantity(err.available).replace(/\.?0+$/, '');
  const unit = item?.unit.name ?? 'satuan';
  return new AppError(
    'INSUFFICIENT_STOCK',
    422,
    `Stok hanya tersisa ${available} ${unit}${item ? ` untuk ${item.name}` : ''}${location ? ` di ${location.code}` : ''}.`,
    {
      itemId: err.itemId,
      locationId: err.locationId,
      requested: err.requested,
      available: err.available,
    },
  );
}

interface LoadedItem {
  id: number;
  code: string;
  name: string;
  kind: 'CONSUMABLE' | 'TOOL';
  minStock: Prisma.Decimal;
  unit: string;
}

async function loadItems(ids: number[]): Promise<Map<number, LoadedItem>> {
  const unique = [...new Set(ids)];
  const rows = await prisma.item.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      code: true,
      name: true,
      kind: true,
      isActive: true,
      minStock: true,
      unit: { select: { name: true } },
    },
  });
  const map = new Map<number, LoadedItem>();
  for (const id of unique) {
    const row = rows.find((r) => r.id === id);
    if (!row) {
      throw AppError.validation(`Barang dengan id ${id} tidak ditemukan.`, [
        { path: 'lines', message: `Barang ${id} tidak ditemukan` },
      ]);
    }
    if (!row.isActive) {
      throw AppError.validation(`Barang ${row.name} sudah nonaktif dan tidak bisa ditransaksikan.`, [
        { path: 'lines', message: `${row.name} nonaktif` },
      ]);
    }
    map.set(id, {
      id: row.id,
      code: row.code,
      name: row.name,
      kind: row.kind,
      minStock: row.minStock,
      unit: row.unit.name,
    });
  }
  return map;
}

async function assertLocations(ids: number[]) {
  const unique = [...new Set(ids)];
  const rows = await prisma.location.findMany({
    where: { id: { in: unique } },
    select: { id: true, code: true, isActive: true },
  });
  for (const id of unique) {
    const row = rows.find((r) => r.id === id);
    if (!row) {
      throw AppError.validation(`Lokasi dengan id ${id} tidak ditemukan.`, [
        { path: 'lines', message: `Lokasi ${id} tidak ditemukan` },
      ]);
    }
    if (!row.isActive) {
      throw AppError.validation(`Lokasi ${row.code} sudah nonaktif.`, [
        { path: 'lines', message: `Lokasi ${row.code} nonaktif` },
      ]);
    }
  }
}

function toResult(applied: AppliedTransaction, warnings: TransactionResult['warnings'] = []): TransactionResult {
  return {
    id: applied.id,
    trxNo: applied.trxNo,
    type: applied.type,
    occurredAt: applied.occurredAt.toISOString(),
    lines: applied.lines.map((l) => ({
      itemId: l.itemId,
      locationId: l.locationId,
      delta: l.delta,
      balanceAfter: l.balanceAfter,
    })),
    warnings,
  };
}

/** Notifikasi dibuat di luar transaksi stok: kegagalannya tidak boleh membatalkan pencatatan. */
async function createLowStockNotifications(notices: ReturnType<typeof evaluateStock>['notices']) {
  if (notices.length === 0) return;
  try {
    const recipients = await prisma.user.findMany({
      where: { isActive: true, role: { in: ['ADMIN', 'PETUGAS'] } },
      select: { id: true },
    });
    await prisma.notification.createMany({
      data: recipients.flatMap((u) =>
        notices.map((n) => ({
          userId: u.id,
          type: n.type,
          title: n.title,
          body: n.body,
          link: n.link,
        })),
      ),
    });
  } catch (err) {
    logger.error({ err }, 'Gagal membuat notifikasi stok menipis');
  }
}

/* ---------- Barang masuk ---------- */

export async function createIn(input: CreateInData, actor: Actor): Promise<TransactionResult> {
  const occurredAt = resolveOccurredAt(input.occurredAt);
  const items = await loadItems(input.lines.map((l) => l.itemId));
  for (const item of items.values()) {
    if (item.kind === 'TOOL') {
      throw AppError.validation(
        `${item.name} adalah alat (satu unit per barang). Barang masuk hanya untuk bahan habis pakai; tambahkan alat baru sebagai barang baru.`,
        [{ path: 'lines', message: `${item.name} adalah alat` }],
      );
    }
  }
  await assertLocations(input.lines.map((l) => l.locationId));

  const applied = await runStockTransaction((tx) =>
    applyStockTransaction(tx, {
      type: 'IN',
      occurredAt,
      createdById: actor.id,
      source: input.source,
      referenceNo: input.referenceNo ?? null,
      note: input.note ?? null,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        locationId: l.locationId,
        delta: l.quantity,
        note: l.note ?? null,
      })),
    }),
  );
  return toResult(applied);
}

/* ---------- Barang keluar ---------- */

export async function createOut(input: CreateOutData, actor: Actor): Promise<TransactionResult> {
  if (actor.role === 'ANGGOTA' && input.actorId != null && input.actorId !== actor.id) {
    throw AppError.forbidden('Anggota hanya dapat mencatat barang keluar atas nama sendiri.');
  }
  const actorId = input.actorId ?? actor.id;
  const occurredAt = resolveOccurredAt(input.occurredAt);

  const taker = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, isActive: true },
  });
  if (!taker || !taker.isActive) {
    throw AppError.validation('Pengambil tidak ditemukan atau sudah nonaktif.', [
      { path: 'actorId', message: 'Pengambil tidak ditemukan atau nonaktif' },
    ]);
  }

  if (input.projectId != null) {
    const project = await prisma.project.findUnique({
      where: { id: input.projectId },
      select: { isActive: true },
    });
    if (!project || !project.isActive) {
      throw AppError.validation('Proyek tidak ditemukan atau sudah nonaktif.', [
        { path: 'projectId', message: 'Proyek tidak ditemukan atau nonaktif' },
      ]);
    }
  }

  const items = await loadItems(input.lines.map((l) => l.itemId));
  for (const item of items.values()) {
    if (item.kind === 'TOOL') {
      throw new AppError(
        'ITEM_IS_TOOL',
        409,
        `${item.name} adalah alat pinjaman. Gunakan alur Peminjaman.`,
        { itemId: item.id },
      );
    }
  }
  await assertLocations(input.lines.map((l) => l.locationId));

  const applied = await runStockTransaction((tx) =>
    applyStockTransaction(tx, {
      type: 'OUT',
      occurredAt,
      createdById: actor.id,
      actorId,
      purpose: input.purpose,
      projectId: input.projectId ?? null,
      projectNote: input.projectNote ?? null,
      note: input.note ?? null,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        locationId: l.locationId,
        delta: toDecimal(l.quantity).negated().toFixed(3),
        note: l.note ?? null,
      })),
    }),
  );

  const changes: StockChange[] = [...items.values()].map((item) => {
    const itemLines = applied.lines.filter((l) => l.itemId === item.id);
    const after = itemLines[itemLines.length - 1]!.balanceAfter;
    const net = sumQuantities(itemLines.map((l) => l.delta));
    return {
      itemId: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      minStock: formatQuantity(item.minStock),
      after,
      before: formatQuantity(toDecimal(after).minus(net)),
    };
  });
  const { warnings, notices } = evaluateStock(changes);
  await createLowStockNotifications(notices);
  return toResult(applied, warnings);
}

/* ---------- Pindah lokasi ---------- */

export async function createMove(input: CreateMoveData, actor: Actor): Promise<TransactionResult> {
  const occurredAt = resolveOccurredAt(input.occurredAt);
  await loadItems(input.lines.map((l) => l.itemId));
  await assertLocations(input.lines.flatMap((l) => [l.fromLocationId, l.toLocationId]));

  const applied = await runStockTransaction((tx) =>
    applyStockTransaction(tx, {
      type: 'MOVE',
      occurredAt,
      createdById: actor.id,
      note: input.note ?? null,
      lines: input.lines.flatMap((l) => [
        {
          itemId: l.itemId,
          locationId: l.fromLocationId,
          delta: toDecimal(l.quantity).negated().toFixed(3),
          note: l.note ?? null,
        },
        { itemId: l.itemId, locationId: l.toLocationId, delta: l.quantity, note: l.note ?? null },
      ]),
    }),
  );
  return toResult(applied);
}

/* ---------- Koreksi ---------- */

export async function correctTransaction(
  id: number,
  input: CorrectTransactionData,
  actor: Actor,
): Promise<TransactionResult> {
  const original = await prisma.transaction.findUnique({
    where: { id },
    select: { id: true, type: true, lines: { select: { itemId: true, locationId: true } } },
  });
  if (!original) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (original.type === 'LOAN' || original.type === 'RETURN') {
    throw AppError.validation('Transaksi peminjaman tidak dapat dikoreksi dari sini. Gunakan alur Peminjaman.');
  }

  const allowed = new Set(original.lines.map((l) => `${l.itemId}:${l.locationId}`));
  for (const line of input.lines) {
    if (!allowed.has(`${line.itemId}:${line.locationId}`)) {
      throw AppError.validation('Baris koreksi harus merujuk barang dan lokasi yang ada pada transaksi asal.', [
        { path: 'lines', message: `Barang ${line.itemId} di lokasi ${line.locationId} tidak ada pada transaksi asal` },
      ]);
    }
  }

  const applied = await runStockTransaction((tx) =>
    applyStockTransaction(tx, {
      type: 'ADJUST',
      createdById: actor.id,
      correctsId: original.id,
      reason: input.reason,
      lines: input.lines.map((l) => ({ itemId: l.itemId, locationId: l.locationId, delta: l.delta })),
    }),
  );
  return toResult(applied);
}

/* ---------- Riwayat ---------- */

export function buildTransactionWhere(
  query: Omit<ListTransactionsQuery, 'page' | 'pageSize'>,
  actor: Actor,
): Prisma.TransactionWhereInput {
  const and: Prisma.TransactionWhereInput[] = [];

  // HIST-08: Anggota hanya melihat transaksi miliknya (sebagai pengambil atau pencatat).
  if (actor.role === 'ANGGOTA') {
    and.push({ OR: [{ actorId: actor.id }, { createdById: actor.id }] });
  }
  if (query.from) and.push({ occurredAt: { gte: parseRangeStart(query.from) } });
  if (query.to) and.push({ occurredAt: { lt: parseRangeEndExclusive(query.to) } });
  if (query.type) and.push({ type: query.type });
  if (query.actorId) and.push({ actorId: query.actorId });
  if (query.projectId) and.push({ projectId: query.projectId });
  if (query.itemId) and.push({ lines: { some: { itemId: query.itemId } } });
  if (query.locationId) and.push({ lines: { some: { locationId: query.locationId } } });
  if (query.q) {
    and.push({
      OR: [
        { trxNo: { contains: query.q } },
        { referenceNo: { contains: query.q } },
        { note: { contains: query.q } },
        { projectNote: { contains: query.q } },
        { lines: { some: { item: { OR: [{ name: { contains: query.q } }, { code: { contains: query.q } }] } } } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

export async function listTransactions(
  query: ListTransactionsQuery,
  actor: Actor,
): Promise<Paginated<TransactionListEntry>> {
  const where = buildTransactionWhere(query, actor);
  const [total, rows] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({
      where,
      include: transactionInclude,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return {
    data: rows.map(toListEntry),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getTransaction(id: number, actor: Actor): Promise<TransactionDetail> {
  const row = await prisma.transaction.findFirst({
    where: { AND: [{ id }, buildTransactionWhere({}, actor)] },
    include: transactionInclude,
  });
  // Transaksi milik orang lain diperlakukan seperti tidak ada agar keberadaannya tidak bocor.
  if (!row) throw AppError.notFound('Transaksi tidak ditemukan.');
  return toDetail(row);
}

export async function listItemHistory(
  itemId: number,
  query: { page: number; pageSize: number },
  actor: Actor,
): Promise<PaginatedItemHistory> {
  const item = await prisma.item.findUnique({ where: { id: itemId }, select: { id: true } });
  if (!item) throw AppError.notFound('Barang tidak ditemukan.');

  const where: Prisma.TransactionLineWhereInput = {
    itemId,
    ...(actor.role === 'ANGGOTA'
      ? { transaction: { OR: [{ actorId: actor.id }, { createdById: actor.id }] } }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.transactionLine.count({ where }),
    prisma.transactionLine.findMany({
      where,
      orderBy: { id: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        location: { select: { code: true } },
        transaction: {
          select: {
            id: true,
            trxNo: true,
            type: true,
            occurredAt: true,
            purpose: true,
            reason: true,
            actor: { select: { name: true } },
            createdBy: { select: { name: true } },
          },
        },
      },
    }),
  ]);
  const data: ItemHistoryEntry[] = rows.map((r) => ({
    lineId: r.id,
    transactionId: r.transaction.id,
    trxNo: r.transaction.trxNo,
    type: r.transaction.type,
    occurredAt: r.transaction.occurredAt.toISOString(),
    locationCode: r.location.code,
    delta: formatQuantity(r.delta),
    balanceAfter: formatQuantity(r.balanceAfter),
    actorName: r.transaction.actor?.name ?? r.transaction.createdBy.name,
    purpose: r.transaction.purpose,
    reason: r.transaction.reason,
  }));
  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

/* ---------- Ekspor ---------- */

const TYPE_LABEL: Record<TrxType, string> = {
  OPENING: 'Stok awal',
  IN: 'Masuk',
  OUT: 'Keluar',
  LOAN: 'Pinjam',
  RETURN: 'Kembali',
  MOVE: 'Pindah',
  ADJUST: 'Koreksi',
};

const PURPOSE_LABEL = {
  PROYEK: 'Proyek/Pekerjaan',
  PERBAIKAN: 'Perbaikan',
  HARIAN: 'Pemakaian harian',
  LAINNYA: 'Lainnya',
} as const;

export async function exportTransactionsCsv(
  query: ExportTransactionsQuery,
  actor: Actor,
): Promise<{ filename: string; content: string }> {
  if (query.format !== 'csv') {
    throw AppError.validation('Format xlsx dan pdf belum tersedia. Gunakan format=csv.', [
      { path: 'format', message: 'Hanya csv yang didukung saat ini' },
    ]);
  }
  const where = buildTransactionWhere(query, actor);
  const rows = await prisma.transaction.findMany({
    where,
    include: transactionInclude,
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: MAX_EXPORT_ROWS + 1,
  });
  if (rows.length > MAX_EXPORT_ROWS) {
    throw AppError.validation(`Terlalu banyak data (lebih dari ${MAX_EXPORT_ROWS} transaksi). Persempit filter.`);
  }

  const header = [
    'No. Transaksi',
    'Waktu (WIB)',
    'Jenis',
    'Kode Barang',
    'Nama Barang',
    'Satuan',
    'Lokasi',
    'Jumlah (+/-)',
    'Saldo Setelah',
    'Pelaku',
    'Pencatat',
    'Keperluan',
    'Proyek/Keterangan',
    'Sumber',
    'No. Referensi',
    'Catatan',
    'Alasan Koreksi',
    'Mengoreksi',
  ];
  const body = rows.flatMap((r) =>
    r.lines.map((l) => [
      r.trxNo,
      formatWib(r.occurredAt),
      TYPE_LABEL[r.type],
      l.item.code,
      l.item.name,
      l.item.unit.name,
      l.location.code,
      formatQuantity(l.delta),
      formatQuantity(l.balanceAfter),
      r.actor?.name ?? '',
      r.createdBy.name,
      r.purpose ? PURPOSE_LABEL[r.purpose] : '',
      [r.project?.name, r.projectNote].filter(Boolean).join(' — '),
      r.source ?? '',
      r.referenceNo ?? '',
      l.note ?? r.note ?? '',
      r.reason ?? '',
      r.corrects?.trxNo ?? '',
    ]),
  );
  const stamp = formatWib(new Date()).slice(0, 10).replaceAll('-', '');
  return { filename: `riwayat-${stamp}.csv`, content: toCsv([header, ...body]) };
}
