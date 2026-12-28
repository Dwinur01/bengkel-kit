import type { Prisma } from '@prisma/client';
import type { ItemDetail, ItemListEntry } from '@bengkelkit/shared';
import { computeStockStatus, formatQuantity, sumQuantities } from '../../lib/decimal.js';

export const itemListInclude = {
  category: { select: { id: true, name: true, codePrefix: true } },
  unit: { select: { id: true, name: true } },
  defaultLocation: { select: { id: true, code: true, name: true } },
  stocks: { select: { quantity: true } },
} satisfies Prisma.ItemInclude;

export const itemDetailInclude = {
  category: { select: { id: true, name: true, codePrefix: true } },
  unit: { select: { id: true, name: true } },
  defaultLocation: { select: { id: true, code: true, name: true } },
  stocks: {
    where: { quantity: { gt: 0 } },
    select: {
      quantity: true,
      location: { select: { id: true, code: true, name: true } },
    },
    orderBy: { location: { code: 'asc' } },
  },
} satisfies Prisma.ItemInclude;

type ListRow = Prisma.ItemGetPayload<{ include: typeof itemListInclude }>;
type DetailRow = Prisma.ItemGetPayload<{ include: typeof itemDetailInclude }>;

export function toListEntry(row: ListRow): ItemListEntry {
  const total = sumQuantities(row.stocks.map((s) => s.quantity));
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    isActive: row.isActive,
    photoUrl: row.photoUrl,
    minStock: formatQuantity(row.minStock),
    totalStock: formatQuantity(total),
    stockStatus: computeStockStatus(total, row.minStock),
    category: row.category,
    unit: row.unit,
    defaultLocation: row.defaultLocation,
  };
}

export function toDetail(row: DetailRow): ItemDetail {
  const total = sumQuantities(row.stocks.map((s) => s.quantity));
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    isActive: row.isActive,
    photoUrl: row.photoUrl,
    minStock: formatQuantity(row.minStock),
    totalStock: formatQuantity(total),
    stockStatus: computeStockStatus(total, row.minStock),
    category: row.category,
    unit: row.unit,
    defaultLocation: row.defaultLocation,
    description: row.description,
    price: row.price ? row.price.toFixed(2) : null,
    supplier: row.supplier,
    condition: row.condition,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    stocks: row.stocks.map((s) => ({
      locationId: s.location.id,
      locationCode: s.location.code,
      locationName: s.location.name,
      quantity: formatQuantity(s.quantity),
    })),
  };
}
