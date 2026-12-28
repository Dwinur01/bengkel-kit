import { Prisma } from '@prisma/client';
import type { StockStatus } from '@bengkelkit/shared';

type DecimalLike = Prisma.Decimal | string | number;

export function toDecimal(value: DecimalLike): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

/** Format tetap 3 desimal untuk jumlah (`"50.000"`). */
export function formatQuantity(value: DecimalLike): string {
  return toDecimal(value).toFixed(3);
}

export function sumQuantities(values: DecimalLike[]): Prisma.Decimal {
  return values.reduce<Prisma.Decimal>((acc, v) => acc.plus(toDecimal(v)), new Prisma.Decimal(0));
}

/** ITEM-07: Aman (> min), Menipis (≤ min dan > 0), Habis (= 0). */
export function computeStockStatus(total: DecimalLike, minStock: DecimalLike): StockStatus {
  const t = toDecimal(total);
  const m = toDecimal(minStock);
  if (t.lte(0)) return 'HABIS';
  if (t.lte(m)) return 'MENIPIS';
  return 'AMAN';
}
