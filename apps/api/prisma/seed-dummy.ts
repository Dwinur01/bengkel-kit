/**
 * Data dummy ±30 barang untuk pengembangan (ROADMAP Fase 1). Idempotent:
 * barang dilewati bila kodenya sudah ada, stok awal hanya dibuat saat barang dibuat.
 * Stok awal dicatat lewat layanan OPENING yang sama dengan API.
 */
import 'dotenv/config';
import type { ItemKind } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { createItemSchema } from '@bengkelkit/shared';
import { createItem } from '../src/modules/items/service.js';

if (process.env.NODE_ENV !== 'development') {
  throw new Error('Seed dummy hanya boleh dijalankan dengan NODE_ENV=development.');
}

const LOCATIONS: { code: string; name: string; parent: string | null }[] = [
  { code: 'RAK-A', name: 'Rak A', parent: null },
  { code: 'RAK-A/L1', name: 'Lantai 1', parent: 'RAK-A' },
  { code: 'RAK-A/L2', name: 'Lantai 2', parent: 'RAK-A' },
  { code: 'RAK-A/L2/K3', name: 'Kotak 3', parent: 'RAK-A/L2' },
  { code: 'RAK-B', name: 'Rak B', parent: null },
  { code: 'RAK-B/L1', name: 'Lantai 1', parent: 'RAK-B' },
  { code: 'RAK-B/L2', name: 'Lantai 2', parent: 'RAK-B' },
  { code: 'RAK-C', name: 'Rak C', parent: null },
  { code: 'RAK-C/L1', name: 'Lantai 1', parent: 'RAK-C' },
  { code: 'GUDANG', name: 'Gudang Belakang', parent: null },
];

interface DummyItem {
  code: string;
  name: string;
  unit: string;
  kind?: ItemKind;
  min: number;
  stock: number;
  loc: string;
}

const ITEMS: DummyItem[] = [
  // Mekanik
  { code: 'MEK-0001', name: 'Baut M8×30', unit: 'pcs', min: 100, stock: 250, loc: 'RAK-A/L2/K3' },
  { code: 'MEK-0002', name: 'Mur M8', unit: 'pcs', min: 100, stock: 180, loc: 'RAK-A/L2/K3' },
  { code: 'MEK-0003', name: 'Ring plat M8', unit: 'pcs', min: 100, stock: 40, loc: 'RAK-A/L2/K3' },
  { code: 'MEK-0004', name: 'Bearing 6204', unit: 'pcs', min: 10, stock: 24, loc: 'RAK-A/L1' },
  { code: 'MEK-0005', name: 'V-belt A-42', unit: 'pcs', min: 4, stock: 0, loc: 'RAK-A/L1' },
  { code: 'MEK-0006', name: 'Oli gardan SAE 90', unit: 'liter', min: 5, stock: 12, loc: 'GUDANG' },
  // Elektrikal
  { code: 'ELK-0007', name: 'Kabel NYA 1,5 mm', unit: 'meter', min: 100, stock: 300, loc: 'RAK-B/L1' },
  { code: 'ELK-0008', name: 'Kabel NYM 3×2,5 mm', unit: 'meter', min: 50, stock: 30, loc: 'RAK-B/L1' },
  { code: 'ELK-0009', name: 'Saklar tunggal', unit: 'pcs', min: 10, stock: 25, loc: 'RAK-B/L2' },
  { code: 'ELK-0010', name: 'Stop kontak', unit: 'pcs', min: 10, stock: 8, loc: 'RAK-B/L2' },
  { code: 'ELK-0011', name: 'MCB 16A', unit: 'pcs', min: 5, stock: 12, loc: 'RAK-B/L2' },
  { code: 'ELK-0012', name: 'Isolasi listrik', unit: 'pcs', min: 10, stock: 40, loc: 'RAK-B/L2' },
  { code: 'ELK-0013', name: 'Lampu LED 12W', unit: 'pcs', min: 10, stock: 0, loc: 'RAK-B/L2' },
  // Alat tangan (satu unit satu barang)
  { code: 'ALT-0003', name: 'Bor Tangan', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C/L1' },
  { code: 'ALT-0004', name: 'Bor Tangan (unit 2)', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C/L1' },
  { code: 'ALT-0005', name: 'Gerinda Tangan 4"', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C/L1' },
  { code: 'ALT-0006', name: 'Obeng set', unit: 'set', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C' },
  { code: 'ALT-0007', name: 'Kunci Inggris 12"', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C' },
  { code: 'ALT-0008', name: 'Tang Kombinasi', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C' },
  { code: 'ALT-0009', name: 'Meteran 5 m', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C' },
  { code: 'ALT-0010', name: 'Palu Besi 1 kg', unit: 'pcs', kind: 'TOOL', min: 0, stock: 1, loc: 'RAK-C' },
  // Bahan habis pakai
  { code: 'BHP-0014', name: 'Amplas grit 120', unit: 'lembar', min: 20, stock: 50, loc: 'RAK-A/L1' },
  { code: 'BHP-0015', name: 'Amplas grit 240', unit: 'lembar', min: 20, stock: 15, loc: 'RAK-A/L1' },
  { code: 'BHP-0016', name: 'Kawat las RB26', unit: 'kg', min: 5, stock: 20, loc: 'GUDANG' },
  { code: 'BHP-0017', name: 'Lem epoxy', unit: 'set', min: 5, stock: 6, loc: 'RAK-A/L1' },
  { code: 'BHP-0018', name: 'Cat semprot hitam', unit: 'pcs', min: 6, stock: 3, loc: 'GUDANG' },
  // Keselamatan
  { code: 'K3-0002', name: 'Sarung tangan kerja', unit: 'set', min: 10, stock: 30, loc: 'RAK-A/L2' },
  { code: 'K3-0003', name: 'Masker debu', unit: 'kotak', min: 5, stock: 8, loc: 'RAK-A/L2' },
  { code: 'K3-0004', name: 'Kacamata safety', unit: 'pcs', min: 10, stock: 22, loc: 'RAK-A/L2' },
  { code: 'K3-0005', name: 'Helm proyek', unit: 'pcs', min: 5, stock: 5, loc: 'GUDANG' },
];

async function seedLocations() {
  const ids = new Map<string, number>();
  for (const loc of LOCATIONS) {
    const row = await prisma.location.upsert({
      where: { code: loc.code },
      update: {},
      create: {
        code: loc.code,
        name: loc.name,
        parentId: loc.parent ? (ids.get(loc.parent) ?? null) : null,
      },
      select: { id: true },
    });
    ids.set(loc.code, row.id);
  }
  return ids;
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true } });
  if (!admin) throw new Error('Jalankan `npm run db:seed` terlebih dahulu (akun Admin belum ada).');

  const locationIds = await seedLocations();
  const categories = new Map((await prisma.category.findMany()).map((c) => [c.codePrefix, c.id]));
  const units = new Map((await prisma.unit.findMany()).map((u) => [u.name, u.id]));

  let created = 0;
  let skipped = 0;
  for (const def of ITEMS) {
    if (await prisma.item.findFirst({ where: { code: def.code }, select: { id: true } })) {
      skipped += 1;
      continue;
    }
    const prefix = def.code.split('-')[0] as string;
    const categoryId = categories.get(prefix);
    const unitId = units.get(def.unit);
    const locationId = locationIds.get(def.loc);
    if (!categoryId || !unitId || !locationId) {
      throw new Error(`Data acuan untuk ${def.code} belum lengkap (kategori/satuan/lokasi).`);
    }
    const input = createItemSchema.parse({
      code: def.code,
      name: def.name,
      categoryId,
      unitId,
      kind: def.kind ?? 'CONSUMABLE',
      minStock: def.min,
      defaultLocationId: locationId,
      initialStock: def.stock > 0 ? def.stock : null,
    });
    await createItem(input, admin.id);
    created += 1;
  }
  console.log(`Seed dummy selesai: ${created} barang dibuat, ${skipped} dilewati.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
