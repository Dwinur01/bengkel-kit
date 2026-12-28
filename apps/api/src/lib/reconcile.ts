import { Prisma, type PrismaClient } from '@prisma/client';
import { formatQuantity } from './decimal.js';

export interface StockDiscrepancy {
  kind: 'LEDGER_VS_STOCK' | 'LAST_BALANCE_VS_TOTAL';
  itemId: number;
  locationId: number | null;
  expected: string;
  actual: string;
}

/**
 * Rekonsiliasi (ROADMAP Fase 2): stok tercatat harus sama dengan jumlah seluruh transaksi.
 *  1. Per (barang, lokasi): SUM(TransactionLine.delta) = StockLevel.quantity
 *  2. Per barang: `balanceAfter` baris terakhir = total StockLevel
 */
export async function findStockDiscrepancies(
  db: Pick<PrismaClient, 'transactionLine' | 'stockLevel'>,
  options: { itemIds?: number[] } = {},
): Promise<StockDiscrepancy[]> {
  const out: StockDiscrepancy[] = [];
  const scope = options.itemIds ? { itemId: { in: options.itemIds } } : {};

  const [ledger, stocks] = await Promise.all([
    db.transactionLine.groupBy({ by: ['itemId', 'locationId'], where: scope, _sum: { delta: true } }),
    db.stockLevel.findMany({ where: scope, select: { itemId: true, locationId: true, quantity: true } }),
  ]);

  const key = (itemId: number, locationId: number) => `${itemId}:${locationId}`;
  const ledgerMap = new Map(
    ledger.map((l) => [key(l.itemId, l.locationId), l._sum.delta ?? new Prisma.Decimal(0)] as const),
  );
  const stockMap = new Map(stocks.map((s) => [key(s.itemId, s.locationId), s.quantity] as const));

  for (const k of new Set([...ledgerMap.keys(), ...stockMap.keys()])) {
    const expected = ledgerMap.get(k) ?? new Prisma.Decimal(0);
    const actual = stockMap.get(k) ?? new Prisma.Decimal(0);
    if (!expected.equals(actual)) {
      const [itemId, locationId] = k.split(':').map(Number) as [number, number];
      out.push({
        kind: 'LEDGER_VS_STOCK',
        itemId,
        locationId,
        expected: formatQuantity(expected),
        actual: formatQuantity(actual),
      });
    }
  }

  const lastIds = await db.transactionLine.groupBy({ by: ['itemId'], where: scope, _max: { id: true } });
  const ids = lastIds.map((r) => r._max.id).filter((id): id is number => id !== null);
  const lastLines = ids.length
    ? await db.transactionLine.findMany({
        where: { id: { in: ids } },
        select: { itemId: true, balanceAfter: true },
      })
    : [];
  const totals = new Map<number, Prisma.Decimal>();
  for (const s of stocks) {
    totals.set(s.itemId, (totals.get(s.itemId) ?? new Prisma.Decimal(0)).plus(s.quantity));
  }
  for (const line of lastLines) {
    const total = totals.get(line.itemId) ?? new Prisma.Decimal(0);
    if (!line.balanceAfter.equals(total)) {
      out.push({
        kind: 'LAST_BALANCE_VS_TOTAL',
        itemId: line.itemId,
        locationId: null,
        expected: formatQuantity(line.balanceAfter),
        actual: formatQuantity(total),
      });
    }
  }
  return out;
}
