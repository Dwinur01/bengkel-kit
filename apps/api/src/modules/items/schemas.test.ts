import {
  createCategorySchema,
  createItemSchema,
  createLocationSchema,
  listItemsQuerySchema,
  updateCategorySchema,
  updateItemSchema,
  updateLocationSchema,
} from '@bengkelkit/shared';
import { describe, expect, it } from 'vitest';
import { buildItemOrderBy } from './service.js';

const baseItem = { name: 'Amplas grit 120', categoryId: 4, unitId: 3 };

describe('createItemSchema', () => {
  it('memberi nilai bawaan dan membiarkan kode kosong untuk dibuat otomatis', () => {
    const parsed = createItemSchema.parse({ ...baseItem, code: null });
    expect(parsed.kind).toBe('CONSUMABLE');
    expect(parsed.minStock).toBe('0');
    expect(parsed.condition).toBe('BAIK');
    expect(parsed.code).toBeNull();
  });

  it('mengubah kode manual menjadi huruf besar', () => {
    expect(createItemSchema.parse({ ...baseItem, code: 'elk-0012' }).code).toBe('ELK-0012');
  });

  it('menerima jumlah angka maupun string dengan maksimal 3 desimal (BR-10)', () => {
    expect(createItemSchema.parse({ ...baseItem, minStock: 2.5 }).minStock).toBe('2.5');
    expect(createItemSchema.safeParse({ ...baseItem, minStock: '1.2345' }).success).toBe(false);
    expect(createItemSchema.safeParse({ ...baseItem, minStock: -1 }).success).toBe(false);
  });

  it('mewajibkan lokasi bila stok awal diisi', () => {
    const res = createItemSchema.safeParse({ ...baseItem, initialStock: 50 });
    expect(res.success).toBe(false);
    expect(
      createItemSchema.safeParse({ ...baseItem, initialStock: 50, defaultLocationId: 7 }).success,
    ).toBe(true);
  });

  it('mengabaikan stok awal 0 tanpa lokasi', () => {
    expect(createItemSchema.safeParse({ ...baseItem, initialStock: 0 }).success).toBe(true);
    expect(createItemSchema.safeParse({ ...baseItem, initialStock: null }).success).toBe(true);
  });

  it('alat (TOOL) hanya boleh stok awal 1', () => {
    const tool = { ...baseItem, kind: 'TOOL', defaultLocationId: 7 };
    expect(createItemSchema.safeParse({ ...tool, initialStock: 1 }).success).toBe(true);
    expect(createItemSchema.safeParse({ ...tool, initialStock: 2 }).success).toBe(false);
  });

  it('menolak field tak dikenal (.strict)', () => {
    expect(createItemSchema.safeParse({ ...baseItem, quantity: 5 }).success).toBe(false);
  });
});

describe('updateItemSchema (BR-04: stok tidak bisa diubah lewat PATCH)', () => {
  it.each(['initialStock', 'quantity', 'stock', 'totalStock', 'stocks'])(
    'menolak field %s',
    (field) => {
      expect(updateItemSchema.safeParse({ name: 'Baru', [field]: 5 }).success).toBe(false);
    },
  );

  it('menerima ubah sebagian dan menolak body kosong', () => {
    expect(updateItemSchema.safeParse({ name: 'Nama baru' }).success).toBe(true);
    expect(updateItemSchema.safeParse({}).success).toBe(false);
  });
});

describe('listItemsQuerySchema', () => {
  it('memberi nilai bawaan paginasi, urutan, dan hanya barang aktif', () => {
    const q = listItemsQuerySchema.parse({});
    expect(q).toMatchObject({ page: 1, pageSize: 20, sort: 'name', isActive: 'true' });
  });

  it('mengubah query string menjadi angka dan membatasi pageSize', () => {
    expect(listItemsQuerySchema.parse({ page: '3', pageSize: '50', categoryId: '4' })).toMatchObject({
      page: 3,
      pageSize: 50,
      categoryId: 4,
    });
    expect(listItemsQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
  });

  it('hanya menerima urutan dari daftar putih', () => {
    expect(listItemsQuerySchema.safeParse({ sort: '-createdAt' }).success).toBe(true);
    expect(listItemsQuerySchema.safeParse({ sort: 'quantity' }).success).toBe(false);
    expect(listItemsQuerySchema.safeParse({ sort: 'name; DROP TABLE Item' }).success).toBe(false);
  });

  it('memvalidasi status stok', () => {
    expect(listItemsQuerySchema.safeParse({ stockStatus: 'MENIPIS' }).success).toBe(true);
    expect(listItemsQuerySchema.safeParse({ stockStatus: 'BANYAK' }).success).toBe(false);
  });
});

describe('buildItemOrderBy', () => {
  it('menerjemahkan awalan minus menjadi menurun dan selalu menambah id sebagai penentu akhir', () => {
    expect(buildItemOrderBy('name')).toEqual([{ name: 'asc' }, { id: 'asc' }]);
    expect(buildItemOrderBy('-createdAt')).toEqual([{ createdAt: 'desc' }, { id: 'asc' }]);
  });
});

describe('skema kategori & lokasi', () => {
  it('prefiks kategori menjadi huruf besar 2–6 karakter', () => {
    expect(createCategorySchema.parse({ name: 'Plumbing', codePrefix: 'plb' }).codePrefix).toBe('PLB');
    expect(createCategorySchema.safeParse({ name: 'X', codePrefix: 'a' }).success).toBe(false);
    expect(createCategorySchema.safeParse({ name: 'Plumbing', codePrefix: 'PL B' }).success).toBe(false);
    expect(updateCategorySchema.safeParse({}).success).toBe(false);
  });

  it('segmen kode lokasi huruf besar tanpa garis miring (jalur disusun server)', () => {
    expect(createLocationSchema.parse({ name: 'Kotak 3', code: 'k3' }).code).toBe('K3');
    expect(createLocationSchema.safeParse({ name: 'Kotak', code: 'RAK-A/L2' }).success).toBe(false);
  });

  it('kode lokasi tidak bisa diubah lewat PATCH', () => {
    expect(updateLocationSchema.safeParse({ code: 'BARU' }).success).toBe(false);
    expect(updateLocationSchema.safeParse({ parentId: 2 }).success).toBe(false);
    expect(updateLocationSchema.safeParse({ name: 'Nama baru' }).success).toBe(true);
  });
});
