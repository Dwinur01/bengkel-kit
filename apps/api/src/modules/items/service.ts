import { Prisma } from '@prisma/client';
import type {
  CreateItemData,
  ItemDetail,
  ItemListEntry,
  ListItemsQuery,
  Paginated,
  StockStatus,
  UpdateItemData,
} from '@bengkelkit/shared';
import { formatItemCode } from '../../lib/codes.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueViolation } from '../../lib/prismaErrors.js';
import { recordOpening } from '../../lib/stock.js';
import { processItemPhoto, removeItemPhoto, saveItemPhoto } from '../../lib/uploads.js';
import { itemDetailInclude, itemListInclude, toDetail, toListEntry } from './mapper.js';

const MAX_AUTO_CODE_ATTEMPTS = 50;

function codeTaken(code: string) {
  return AppError.conflict('CODE_TAKEN', `Kode barang ${code} sudah dipakai.`, { code });
}

/** Kode otomatis `PREFIKS-NNNN` dengan menaikkan `lastSeq` di transaksi yang sama (DATABASE.md 4.5). */
export async function generateItemCode(
  tx: Prisma.TransactionClient,
  categoryId: number,
): Promise<string> {
  for (let attempt = 0; attempt < MAX_AUTO_CODE_ATTEMPTS; attempt += 1) {
    const category = await tx.category.update({
      where: { id: categoryId },
      data: { lastSeq: { increment: 1 } },
      select: { codePrefix: true, lastSeq: true },
    });
    const code = formatItemCode(category.codePrefix, category.lastSeq);
    const exists = await tx.item.findFirst({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  throw new Error('Gagal membuat kode barang otomatis.');
}

async function assertReferences(refs: {
  categoryId?: number;
  unitId?: number;
  defaultLocationId?: number | null;
}) {
  if (refs.categoryId !== undefined) {
    const ok = await prisma.category.findUnique({ where: { id: refs.categoryId }, select: { id: true } });
    if (!ok) {
      throw AppError.validation('Kategori tidak ditemukan.', [
        { path: 'categoryId', message: 'Kategori tidak ditemukan' },
      ]);
    }
  }
  if (refs.unitId !== undefined) {
    const ok = await prisma.unit.findUnique({ where: { id: refs.unitId }, select: { id: true } });
    if (!ok) {
      throw AppError.validation('Satuan tidak ditemukan.', [
        { path: 'unitId', message: 'Satuan tidak ditemukan' },
      ]);
    }
  }
  if (refs.defaultLocationId) {
    const loc = await prisma.location.findUnique({
      where: { id: refs.defaultLocationId },
      select: { isActive: true },
    });
    if (!loc || !loc.isActive) {
      throw AppError.validation('Lokasi tidak ditemukan atau sudah nonaktif.', [
        { path: 'defaultLocationId', message: 'Lokasi tidak ditemukan atau sudah nonaktif' },
      ]);
    }
  }
}

export async function isCodeAvailable(code: string, excludeId?: number): Promise<boolean> {
  const found = await prisma.item.findFirst({
    where: { code: code.toUpperCase(), ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  return !found;
}

export async function getItemDetail(id: number): Promise<ItemDetail> {
  const row = await prisma.item.findUnique({ where: { id }, include: itemDetailInclude });
  if (!row) throw AppError.notFound('Barang tidak ditemukan.');
  return toDetail(row);
}

export async function createItem(input: CreateItemData, userId: number): Promise<ItemDetail> {
  await assertReferences({
    categoryId: input.categoryId,
    unitId: input.unitId,
    defaultLocationId: input.defaultLocationId,
  });

  const manualCode = input.code ?? null;
  if (manualCode && !(await isCodeAvailable(manualCode))) throw codeTaken(manualCode);

  const hasStock = input.initialStock != null && Number(input.initialStock) > 0;

  try {
    const itemId = await prisma.$transaction(
      async (tx) => {
        const code = manualCode ?? (await generateItemCode(tx, input.categoryId));
        const item = await tx.item.create({
          data: {
            code,
            name: input.name,
            categoryId: input.categoryId,
            unitId: input.unitId,
            kind: input.kind,
            description: input.description ?? null,
            minStock: new Prisma.Decimal(input.minStock),
            price: input.price != null ? new Prisma.Decimal(input.price) : null,
            supplier: input.supplier ?? null,
            condition: input.condition,
            defaultLocationId: input.defaultLocationId ?? null,
          },
          select: { id: true },
        });

        if (hasStock) {
          await recordOpening(tx, {
            itemId: item.id,
            locationId: input.defaultLocationId as number,
            quantity: input.initialStock as string,
            createdById: userId,
          });
        }
        return item.id;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    return await getItemDetail(itemId);
  } catch (err) {
    if (isUniqueViolation(err) && manualCode) throw codeTaken(manualCode);
    throw err;
  }
}

export async function updateItem(id: number, input: UpdateItemData): Promise<ItemDetail> {
  const existing = await prisma.item.findUnique({ where: { id }, select: { id: true, code: true } });
  if (!existing) throw AppError.notFound('Barang tidak ditemukan.');

  await assertReferences({
    categoryId: input.categoryId,
    unitId: input.unitId,
    defaultLocationId: input.defaultLocationId,
  });

  if (input.code && input.code !== existing.code && !(await isCodeAvailable(input.code, id))) {
    throw codeTaken(input.code);
  }

  try {
    await prisma.item.update({
      where: { id },
      data: {
        code: input.code,
        name: input.name,
        categoryId: input.categoryId,
        unitId: input.unitId,
        kind: input.kind,
        description: input.description,
        minStock: input.minStock !== undefined ? new Prisma.Decimal(input.minStock) : undefined,
        price:
          input.price === undefined
            ? undefined
            : input.price === null
              ? null
              : new Prisma.Decimal(input.price),
        supplier: input.supplier,
        condition: input.condition,
        defaultLocationId: input.defaultLocationId,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err) && input.code) throw codeTaken(input.code);
    throw err;
  }
  return getItemDetail(id);
}

export async function deactivateItem(id: number): Promise<ItemDetail> {
  const existing = await prisma.item.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw AppError.notFound('Barang tidak ditemukan.');
  await prisma.item.update({ where: { id }, data: { isActive: false } });
  return getItemDetail(id);
}

export async function getItemCode(id: number): Promise<string> {
  const row = await prisma.item.findUnique({ where: { id }, select: { code: true } });
  if (!row) throw AppError.notFound('Barang tidak ditemukan.');
  return row.code;
}

export async function setItemPhoto(id: number, file: Buffer | undefined): Promise<ItemDetail> {
  const existing = await prisma.item.findUnique({
    where: { id },
    select: { id: true, photoUrl: true },
  });
  if (!existing) throw AppError.notFound('Barang tidak ditemukan.');
  if (!file || file.length === 0) {
    throw AppError.validation('Berkas foto wajib diunggah pada field "photo".');
  }

  const processed = await processItemPhoto(file);
  const url = await saveItemPhoto(processed);
  try {
    await prisma.item.update({ where: { id }, data: { photoUrl: url } });
  } catch (err) {
    await removeItemPhoto(url);
    throw err;
  }
  await removeItemPhoto(existing.photoUrl);
  return getItemDetail(id);
}

/** Id barang dengan status stok tertentu (total stok dibandingkan stok minimum). */
async function itemIdsByStockStatus(status: StockStatus): Promise<number[]> {
  const rows = await prisma.$queryRaw<{ id: number | bigint }[]>(Prisma.sql`
    SELECT i.id AS id
    FROM \`Item\` i
    LEFT JOIN (
      SELECT itemId, SUM(quantity) AS total FROM \`StockLevel\` GROUP BY itemId
    ) s ON s.itemId = i.id
    WHERE CASE
      WHEN COALESCE(s.total, 0) <= 0 THEN 'HABIS'
      WHEN COALESCE(s.total, 0) <= i.minStock THEN 'MENIPIS'
      ELSE 'AMAN'
    END = ${status}
  `);
  return rows.map((r) => Number(r.id));
}

export function buildItemOrderBy(sort: ListItemsQuery['sort']): Prisma.ItemOrderByWithRelationInput[] {
  const desc = sort.startsWith('-');
  const field = (desc ? sort.slice(1) : sort) as 'name' | 'code' | 'createdAt';
  return [{ [field]: desc ? 'desc' : 'asc' }, { id: 'asc' }];
}

export async function listItems(query: ListItemsQuery): Promise<Paginated<ItemListEntry>> {
  const and: Prisma.ItemWhereInput[] = [];

  if (query.isActive !== 'all') and.push({ isActive: query.isActive === 'true' });
  if (query.categoryId) and.push({ categoryId: query.categoryId });
  if (query.kind) and.push({ kind: query.kind });

  if (query.q) {
    const locationMatch: Prisma.LocationWhereInput = {
      OR: [{ code: { contains: query.q } }, { name: { contains: query.q } }],
    };
    and.push({
      OR: [
        { name: { contains: query.q } },
        { code: { contains: query.q } },
        { stocks: { some: { quantity: { gt: 0 }, location: locationMatch } } },
        { defaultLocation: locationMatch },
      ],
    });
  }

  if (query.locationId) {
    and.push({
      OR: [
        { stocks: { some: { locationId: query.locationId, quantity: { gt: 0 } } } },
        { defaultLocationId: query.locationId },
      ],
    });
  }

  if (query.stockStatus) {
    and.push({ id: { in: await itemIdsByStockStatus(query.stockStatus) } });
  }

  const where: Prisma.ItemWhereInput = and.length ? { AND: and } : {};

  const [total, rows] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      include: itemListInclude,
      orderBy: buildItemOrderBy(query.sort),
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
