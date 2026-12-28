import { Prisma } from '@prisma/client';
import type { InSource, Purpose, TrxType } from '@bengkelkit/shared';
import { formatQuantity } from './decimal.js';

const TRX_TIME_ZONE = 'Asia/Jakarta';

/** Tanggal WIB berformat `YYYYMMDD` untuk nomor transaksi (BR-08, BR-09). */
export function trxDateKey(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TRX_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(at)
    .replaceAll('-', '');
}

export function formatTrxNo(dateKey: string, seq: number): string {
  return `TRX-${dateKey}-${String(seq).padStart(4, '0')}`;
}

/**
 * Nomor transaksi berurutan per hari. `INSERT … ON DUPLICATE KEY UPDATE` mengunci baris
 * penghitung sampai transaksi selesai, sehingga nomor tidak ganda pada permintaan paralel.
 */
export async function nextTrxNo(tx: Prisma.TransactionClient, at: Date): Promise<string> {
  const key = trxDateKey(at);
  await tx.$executeRaw`INSERT INTO \`DailyCounter\` (\`key\`, \`value\`) VALUES (${key}, 1) ON DUPLICATE KEY UPDATE \`value\` = \`value\` + 1`;
  const row = await tx.dailyCounter.findUniqueOrThrow({ where: { key } });
  return formatTrxNo(key, row.value);
}

/** Dilempar bila pengurangan stok bersyarat tidak mengenai baris mana pun (BR-03, OUT-04). */
export class InsufficientStockError extends Error {
  constructor(
    public readonly itemId: number,
    public readonly locationId: number,
    public readonly requested: string,
    public readonly available: string,
  ) {
    super(`Stok tidak cukup: diminta ${requested}, tersedia ${available}.`);
    this.name = 'InsufficientStockError';
  }
}

export interface StockLineInput {
  itemId: number;
  locationId: number;
  /** Bertanda: positif = masuk, negatif = keluar. */
  delta: string;
  note?: string | null;
}

export interface StockTransactionInput {
  type: TrxType;
  occurredAt?: Date;
  createdById: number;
  actorId?: number | null;
  purpose?: Purpose | null;
  projectId?: number | null;
  projectNote?: string | null;
  source?: InSource | null;
  referenceNo?: string | null;
  note?: string | null;
  reason?: string | null;
  correctsId?: number | null;
  lines: StockLineInput[];
}

export interface AppliedLine {
  itemId: number;
  locationId: number;
  delta: string;
  balanceAfter: string;
  note: string | null;
}

export interface AppliedTransaction {
  id: number;
  trxNo: string;
  type: TrxType;
  occurredAt: Date;
  lines: AppliedLine[];
}

/**
 * SATU-SATUNYA jalur perubahan stok (BR-04). Harus dipanggil di dalam `prisma.$transaction`
 * dengan isolasi READ COMMITTED atau lebih tinggi. Urutan mengikuti DATABASE.md 4.4:
 * nomor → header → perubahan `StockLevel` per baris → `TransactionLine`.
 *
 * - Penambahan memakai upsert; pengurangan memakai `UPDATE … WHERE quantity >= ?` atomik (4.3).
 * - Baris diterapkan berurutan menurut (itemId, locationId) agar dua transaksi paralel selalu
 *   mengunci baris dengan urutan sama (mencegah deadlock); urutan input dipertahankan untuk
 *   `TransactionLine` dan saldo.
 * - `balanceAfter` = saldo TOTAL barang setelah baris itu. Untuk MOVE total tidak berubah,
 *   sehingga kedua baris memakai saldo akhir.
 */
export async function applyStockTransaction(
  tx: Prisma.TransactionClient,
  input: StockTransactionInput,
): Promise<AppliedTransaction> {
  if (input.lines.length === 0) throw new Error('Transaksi stok harus memiliki minimal satu baris.');

  const parsed = input.lines.map((line, index) => {
    const delta = new Prisma.Decimal(line.delta);
    if (delta.isZero()) throw new Error('Selisih stok tidak boleh nol.');
    return { ...line, delta, index };
  });

  const occurredAt = input.occurredAt ?? new Date();
  const trxNo = await nextTrxNo(tx, occurredAt);

  const header = await tx.transaction.create({
    data: {
      trxNo,
      type: input.type,
      occurredAt,
      createdById: input.createdById,
      actorId: input.actorId ?? null,
      purpose: input.purpose ?? null,
      projectId: input.projectId ?? null,
      projectNote: input.projectNote ?? null,
      source: input.source ?? null,
      referenceNo: input.referenceNo ?? null,
      note: input.note ?? null,
      reason: input.reason ?? null,
      correctsId: input.correctsId ?? null,
    },
    select: { id: true },
  });

  const lockOrder = [...parsed].sort(
    (a, b) => a.itemId - b.itemId || a.locationId - b.locationId || a.index - b.index,
  );
  for (const line of lockOrder) {
    if (line.delta.gt(0)) {
      await tx.stockLevel.upsert({
        where: { itemId_locationId: { itemId: line.itemId, locationId: line.locationId } },
        update: { quantity: { increment: line.delta } },
        create: { itemId: line.itemId, locationId: line.locationId, quantity: line.delta },
      });
      continue;
    }

    const qty = line.delta.abs().toFixed(3);
    const affected = await tx.$executeRaw`
      UPDATE \`StockLevel\`
         SET \`quantity\` = \`quantity\` - ${qty}, \`updatedAt\` = CURRENT_TIMESTAMP(3)
       WHERE \`itemId\` = ${line.itemId}
         AND \`locationId\` = ${line.locationId}
         AND \`quantity\` >= ${qty}`;
    if (affected === 0) {
      const current = await tx.stockLevel.findUnique({
        where: { itemId_locationId: { itemId: line.itemId, locationId: line.locationId } },
        select: { quantity: true },
      });
      throw new InsufficientStockError(
        line.itemId,
        line.locationId,
        qty,
        current ? formatQuantity(current.quantity) : '0.000',
      );
    }
  }

  const itemIds = [...new Set(parsed.map((l) => l.itemId))];
  const totals = await tx.stockLevel.groupBy({
    by: ['itemId'],
    where: { itemId: { in: itemIds } },
    _sum: { quantity: true },
  });
  const finalTotal = new Map(
    totals.map((t) => [t.itemId, t._sum.quantity ?? new Prisma.Decimal(0)] as const),
  );

  const running = new Map<number, Prisma.Decimal>();
  for (const itemId of itemIds) {
    const net = parsed.filter((l) => l.itemId === itemId).reduce((a, l) => a.plus(l.delta), new Prisma.Decimal(0));
    running.set(itemId, (finalTotal.get(itemId) ?? new Prisma.Decimal(0)).minus(net));
  }

  const applied: AppliedLine[] = parsed.map((line) => {
    const total =
      input.type === 'MOVE'
        ? (finalTotal.get(line.itemId) ?? new Prisma.Decimal(0))
        : running.get(line.itemId)!.plus(line.delta);
    running.set(line.itemId, running.get(line.itemId)!.plus(line.delta));
    return {
      itemId: line.itemId,
      locationId: line.locationId,
      delta: formatQuantity(line.delta),
      balanceAfter: formatQuantity(total),
      note: line.note ?? null,
    };
  });

  await tx.transactionLine.createMany({
    data: applied.map((l) => ({
      transactionId: header.id,
      itemId: l.itemId,
      locationId: l.locationId,
      delta: new Prisma.Decimal(l.delta),
      balanceAfter: new Prisma.Decimal(l.balanceAfter),
      note: l.note,
    })),
  });

  return { id: header.id, trxNo, type: input.type, occurredAt, lines: applied };
}

export interface OpeningParams {
  itemId: number;
  locationId: number;
  quantity: string;
  createdById: number;
  at?: Date;
}

/** Stok awal barang (BR-04, ITEM-04): transaksi `OPENING` lewat jalur tunggal di atas. */
export async function recordOpening(tx: Prisma.TransactionClient, params: OpeningParams) {
  if (new Prisma.Decimal(params.quantity).lte(0)) {
    throw new Error('Jumlah stok awal harus lebih dari 0.');
  }
  const result = await applyStockTransaction(tx, {
    type: 'OPENING',
    occurredAt: params.at,
    createdById: params.createdById,
    note: 'Stok awal',
    lines: [{ itemId: params.itemId, locationId: params.locationId, delta: params.quantity }],
  });
  return { id: result.id, trxNo: result.trxNo };
}
