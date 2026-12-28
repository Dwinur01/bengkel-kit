import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  InsufficientStockError,
  applyStockTransaction,
  formatTrxNo,
  recordOpening,
  trxDateKey,
} from './stock.js';

describe('nomor transaksi (BR-08, BR-09)', () => {
  it('memakai tanggal WIB, bukan UTC', () => {
    expect(trxDateKey(new Date('2026-12-15T16:59:00Z'))).toBe('20261215');
    expect(trxDateKey(new Date('2026-12-15T17:30:00Z'))).toBe('20261216');
  });

  it('memformat TRX-YYYYMMDD-NNNN', () => {
    expect(formatTrxNo('20261215', 7)).toBe('TRX-20261215-0007');
    expect(formatTrxNo('20261215', 12345)).toBe('TRX-20261215-12345');
  });
});

interface FakeOptions {
  counter?: number;
  /** Total akhir per barang setelah semua perubahan stok diterapkan. */
  finalTotals: Record<number, string>;
  /** Hasil UPDATE bersyarat berurutan; 0 = stok tidak cukup. Bawaan: selalu 1. */
  affected?: number[];
  currentQuantity?: string | null;
}

function fakeTx(opts: FakeOptions) {
  const affectedQueue = [...(opts.affected ?? [])];
  const upsertOrder: [number, number][] = [];
  const decrementOrder: [number, number][] = [];
  let createdHeader: Record<string, unknown> | undefined;
  let createdLines: Record<string, unknown>[] = [];

  const tx = {
    $executeRaw: vi.fn(async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      // Panggilan penghitung harian hanya membawa 1 nilai (kunci); UPDATE stok membawa 4 (jumlah, barang, lokasi, jumlah).
      if (values.length === 1) return 1;
      decrementOrder.push([values[1] as number, values[2] as number]);
      return affectedQueue.length ? (affectedQueue.shift() as number) : 1;
    }),
    dailyCounter: {
      findUniqueOrThrow: vi.fn(async () => ({ key: 'x', value: opts.counter ?? 3 })),
    },
    transaction: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => {
        createdHeader = args.data;
        return { id: 77 };
      }),
    },
    stockLevel: {
      upsert: vi.fn(async (args: { where: { itemId_locationId: { itemId: number; locationId: number } } }) => {
        const k = args.where.itemId_locationId;
        upsertOrder.push([k.itemId, k.locationId]);
        return {};
      }),
      findUnique: vi.fn(async () =>
        opts.currentQuantity === null ? null : { quantity: new Prisma.Decimal(opts.currentQuantity ?? '0') },
      ),
      groupBy: vi.fn(async () =>
        Object.entries(opts.finalTotals).map(([itemId, total]) => ({
          itemId: Number(itemId),
          _sum: { quantity: new Prisma.Decimal(total) },
        })),
      ),
    },
    transactionLine: {
      createMany: vi.fn(async (args: { data: Record<string, unknown>[] }) => {
        createdLines = args.data;
        return { count: args.data.length };
      }),
    },
  };
  return {
    tx: tx as unknown as Prisma.TransactionClient,
    raw: tx,
    upsertOrder,
    decrementOrder,
    header: () => createdHeader,
    lines: () => createdLines,
  };
}

const AT = new Date('2026-12-15T05:00:00Z');

describe('applyStockTransaction', () => {
  it('membuat nomor, header, dan baris dengan saldo total yang benar (IN dua baris, barang sama)', async () => {
    const f = fakeTx({ finalTotals: { 9: '30' } });
    const res = await applyStockTransaction(f.tx, {
      type: 'IN',
      occurredAt: AT,
      createdById: 2,
      source: 'PEMBELIAN',
      lines: [
        { itemId: 9, locationId: 4, delta: '10' },
        { itemId: 9, locationId: 5, delta: '5' },
      ],
    });

    expect(res.trxNo).toBe('TRX-20261215-0003');
    expect(f.header()).toMatchObject({ type: 'IN', source: 'PEMBELIAN', createdById: 2, trxNo: 'TRX-20261215-0003' });
    // Total akhir 30 → sebelum transaksi 15 → setelah baris 1 = 25, setelah baris 2 = 30.
    expect(res.lines.map((l) => l.balanceAfter)).toEqual(['25.000', '30.000']);
    expect(res.lines.map((l) => l.delta)).toEqual(['10.000', '5.000']);
    expect(f.lines()).toHaveLength(2);
    expect(f.raw.transactionLine.createMany).toHaveBeenCalledTimes(1);
  });

  it('mengurangi stok dengan UPDATE bersyarat dan melempar InsufficientStockError bila 0 baris terpengaruh', async () => {
    const f = fakeTx({ finalTotals: { 1: '5' }, affected: [0], currentQuantity: '5.000' });
    const attempt = applyStockTransaction(f.tx, {
      type: 'OUT',
      createdById: 1,
      lines: [{ itemId: 1, locationId: 3, delta: '-8' }],
    });
    await expect(attempt).rejects.toBeInstanceOf(InsufficientStockError);
    await expect(attempt).rejects.toMatchObject({ itemId: 1, locationId: 3, requested: '8.000', available: '5.000' });
    expect(f.raw.transactionLine.createMany).not.toHaveBeenCalled();
  });

  it('melaporkan tersedia 0 bila baris StockLevel belum ada', async () => {
    const f = fakeTx({ finalTotals: {}, affected: [0], currentQuantity: null });
    await expect(
      applyStockTransaction(f.tx, { type: 'OUT', createdById: 1, lines: [{ itemId: 1, locationId: 3, delta: '-1' }] }),
    ).rejects.toMatchObject({ available: '0.000' });
  });

  it('menerapkan perubahan menurut urutan (itemId, locationId) untuk mencegah deadlock', async () => {
    const f = fakeTx({ finalTotals: { 1: '2', 2: '1' } });
    await applyStockTransaction(f.tx, {
      type: 'IN',
      createdById: 1,
      lines: [
        { itemId: 2, locationId: 1, delta: '1' },
        { itemId: 1, locationId: 9, delta: '1' },
        { itemId: 1, locationId: 2, delta: '1' },
      ],
    });
    expect(f.upsertOrder).toEqual([
      [1, 2],
      [1, 9],
      [2, 1],
    ]);
  });

  it('MOVE: dua baris (−/+) dengan saldo total yang tidak berubah di kedua baris', async () => {
    const f = fakeTx({ finalTotals: { 5: '40' } });
    const res = await applyStockTransaction(f.tx, {
      type: 'MOVE',
      createdById: 1,
      lines: [
        { itemId: 5, locationId: 1, delta: '-15' },
        { itemId: 5, locationId: 2, delta: '15' },
      ],
    });
    expect(res.lines.map((l) => l.delta)).toEqual(['-15.000', '15.000']);
    expect(res.lines.map((l) => l.balanceAfter)).toEqual(['40.000', '40.000']);
    expect(f.decrementOrder).toEqual([[5, 1]]);
    expect(f.upsertOrder).toEqual([[5, 2]]);
  });

  it('menyimpan referensi koreksi dan alasan pada header ADJUST', async () => {
    const f = fakeTx({ finalTotals: { 1: '24' } });
    await applyStockTransaction(f.tx, {
      type: 'ADJUST',
      createdById: 1,
      correctsId: 12,
      reason: 'Salah input jumlah',
      lines: [{ itemId: 1, locationId: 3, delta: '4' }],
    });
    expect(f.header()).toMatchObject({ type: 'ADJUST', correctsId: 12, reason: 'Salah input jumlah' });
  });

  it('menolak transaksi tanpa baris dan baris berselisih nol', async () => {
    const f = fakeTx({ finalTotals: {} });
    await expect(applyStockTransaction(f.tx, { type: 'IN', createdById: 1, lines: [] })).rejects.toThrow();
    await expect(
      applyStockTransaction(f.tx, { type: 'IN', createdById: 1, lines: [{ itemId: 1, locationId: 1, delta: '0' }] }),
    ).rejects.toThrow();
  });
});

describe('recordOpening', () => {
  it('mencatat satu transaksi OPENING lewat jalur tunggal', async () => {
    const f = fakeTx({ finalTotals: { 9: '7' } });
    const res = await recordOpening(f.tx, {
      itemId: 9,
      locationId: 4,
      quantity: '7',
      createdById: 2,
      at: AT,
    });
    expect(res.trxNo).toBe('TRX-20261215-0003');
    expect(f.header()).toMatchObject({ type: 'OPENING', note: 'Stok awal', createdById: 2 });
    expect(f.lines()).toHaveLength(1);
  });

  it('menolak jumlah nol atau negatif', async () => {
    const f = fakeTx({ finalTotals: {} });
    await expect(recordOpening(f.tx, { itemId: 1, locationId: 1, quantity: '0', createdById: 1 })).rejects.toThrow();
  });
});
