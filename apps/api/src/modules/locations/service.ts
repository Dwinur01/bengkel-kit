import type {
  CreateLocationInput,
  LocationContentEntry,
  LocationDetail,
  LocationNode,
  UpdateLocationInput,
} from '@bengkelkit/shared';
import { MAX_LOCATION_CODE_LENGTH, buildLocationCode } from '../../lib/codes.js';
import { formatQuantity } from '../../lib/decimal.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueViolation } from '../../lib/prismaErrors.js';

export interface LocationRow {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  note: string | null;
  capacity: number | null;
  isActive: boolean;
}

/** Menyusun pohon dari daftar datar (urut kode). Induk yang tak ditemukan dianggap akar. */
export function buildLocationTree(
  rows: LocationRow[],
  itemCounts: ReadonlyMap<number, number>,
): LocationNode[] {
  const nodes = new Map<number, LocationNode>();
  for (const row of rows) {
    nodes.set(row.id, { ...row, itemCount: itemCounts.get(row.id) ?? 0, children: [] });
  }
  const roots: LocationNode[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id)!;
    const parent = row.parentId === null ? undefined : nodes.get(row.parentId);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

async function loadItemCounts(): Promise<Map<number, number>> {
  const grouped = await prisma.stockLevel.groupBy({
    by: ['locationId'],
    where: { quantity: { gt: 0 } },
    _count: { _all: true },
  });
  return new Map(grouped.map((g) => [g.locationId, g._count._all]));
}

const locationSelect = {
  id: true,
  code: true,
  name: true,
  parentId: true,
  note: true,
  capacity: true,
  isActive: true,
} as const;

export async function listLocations(flat: boolean): Promise<LocationNode[]> {
  const [rows, counts] = await Promise.all([
    prisma.location.findMany({ orderBy: { code: 'asc' }, select: locationSelect }),
    loadItemCounts(),
  ]);
  if (flat) {
    return rows.map((r) => ({ ...r, itemCount: counts.get(r.id) ?? 0, children: [] }));
  }
  return buildLocationTree(rows, counts);
}

export async function getLocation(id: number): Promise<LocationDetail> {
  const row = await prisma.location.findUnique({
    where: { id },
    include: {
      parent: { select: { id: true, code: true, name: true } },
      children: {
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, isActive: true },
      },
      stocks: {
        where: { quantity: { gt: 0 } },
        include: { item: { select: { id: true, code: true, name: true, unit: { select: { name: true } } } } },
      },
    },
  });
  if (!row) throw AppError.notFound('Lokasi tidak ditemukan.');

  const contents: LocationContentEntry[] = row.stocks
    .map((s) => ({
      itemId: s.item.id,
      itemCode: s.item.code,
      itemName: s.item.name,
      unit: s.item.unit.name,
      quantity: formatQuantity(s.quantity),
    }))
    .sort((a, b) => a.itemName.localeCompare(b.itemName, 'id'));

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    parentId: row.parentId,
    note: row.note,
    capacity: row.capacity,
    isActive: row.isActive,
    itemCount: contents.length,
    parent: row.parent,
    children: row.children,
    contents,
  };
}

export async function createLocation(input: CreateLocationInput): Promise<LocationDetail> {
  let parentCode: string | null = null;
  if (input.parentId) {
    const parent = await prisma.location.findUnique({
      where: { id: input.parentId },
      select: { code: true, isActive: true },
    });
    if (!parent) {
      throw AppError.validation('Lokasi induk tidak ditemukan.', [
        { path: 'parentId', message: 'Lokasi induk tidak ditemukan' },
      ]);
    }
    if (!parent.isActive) {
      throw AppError.validation('Lokasi induk sudah nonaktif.', [
        { path: 'parentId', message: 'Lokasi induk sudah nonaktif' },
      ]);
    }
    parentCode = parent.code;
  }

  const code = buildLocationCode(parentCode, input.code);
  if (code.length > MAX_LOCATION_CODE_LENGTH) {
    throw AppError.validation(`Jalur kode lokasi maksimal ${MAX_LOCATION_CODE_LENGTH} karakter.`, [
      { path: 'code', message: `Jalur "${code}" terlalu panjang` },
    ]);
  }

  const taken = await prisma.location.findFirst({ where: { code }, select: { id: true } });
  if (taken) throw AppError.conflict('CODE_TAKEN', `Kode lokasi ${code} sudah dipakai.`);

  try {
    const created = await prisma.location.create({
      data: {
        code,
        name: input.name,
        parentId: input.parentId ?? null,
        note: input.note ?? null,
        capacity: input.capacity ?? null,
      },
      select: { id: true },
    });
    return getLocation(created.id);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', `Kode lokasi ${code} sudah dipakai.`);
    }
    throw err;
  }
}

export async function updateLocation(id: number, input: UpdateLocationInput) {
  const existing = await prisma.location.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw AppError.notFound('Lokasi tidak ditemukan.');
  await prisma.location.update({
    where: { id },
    data: { name: input.name, note: input.note, capacity: input.capacity },
  });
  return getLocation(id);
}

/** LOC-04: tidak bisa dinonaktifkan bila masih berisi stok atau punya sub-lokasi aktif. */
export async function deactivateLocation(id: number) {
  const existing = await prisma.location.findUnique({
    where: { id },
    select: { id: true, code: true },
  });
  if (!existing) throw AppError.notFound('Lokasi tidak ditemukan.');

  const [activeChildren, stocked] = await Promise.all([
    prisma.location.count({ where: { parentId: id, isActive: true } }),
    prisma.stockLevel.count({ where: { locationId: id, quantity: { gt: 0 } } }),
  ]);
  if (activeChildren > 0) {
    throw AppError.conflict(
      'LOCATION_NOT_EMPTY',
      `Lokasi ${existing.code} masih memiliki ${activeChildren} sub-lokasi aktif.`,
      { activeChildren, stockedItems: stocked },
    );
  }
  if (stocked > 0) {
    throw AppError.conflict(
      'LOCATION_NOT_EMPTY',
      `Lokasi ${existing.code} masih berisi ${stocked} jenis barang.`,
      { activeChildren, stockedItems: stocked },
    );
  }

  await prisma.location.update({ where: { id }, data: { isActive: false } });
  return getLocation(id);
}

export async function getLocationCode(id: number): Promise<string> {
  const row = await prisma.location.findUnique({ where: { id }, select: { code: true } });
  if (!row) throw AppError.notFound('Lokasi tidak ditemukan.');
  return row.code;
}
