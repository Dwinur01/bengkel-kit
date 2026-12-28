import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootstrapApi, type ApiContext } from '../../test/fixtures.js';

// Memaksa pencatatan stok awal gagal untuk memastikan seluruh transaksi database dibatalkan.
vi.mock('../../lib/stock.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/stock.js')>();
  return { ...actual, recordOpening: vi.fn().mockRejectedValue(new Error('gagal sengaja')) };
});

const skip = process.env.SKIP_DB_TESTS === '1';

describe.skipIf(skip)('Barang: rollback bila stok awal gagal (integrasi)', () => {
  let ctx: ApiContext;

  beforeAll(async () => {
    ctx = await bootstrapApi();
  });
  afterAll(async () => {
    await ctx?.close();
  });

  it('tidak menyimpan barang dan tidak menaikkan urutan kode', async () => {
    const cat = await ctx.prisma.category.create({
      data: { name: `Rollback ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
    });
    const unit = await ctx.prisma.unit.create({ data: { name: `ur${ctx.suffix}` } });
    const loc = await ctx.prisma.location.create({
      data: { code: `RB${ctx.suffix}`.toUpperCase(), name: 'Lokasi rollback' },
    });
    const name = `Barang rollback ${ctx.suffix}`;

    const res = await request(ctx.app)
      .post('/api/v1/items')
      .set('Authorization', ctx.bearer('ADMIN'))
      .send({ name, categoryId: cat.id, unitId: unit.id, defaultLocationId: loc.id, initialStock: 10 });

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    expect(await ctx.prisma.item.count({ where: { name } })).toBe(0);
    expect(await ctx.prisma.stockLevel.count({ where: { locationId: loc.id } })).toBe(0);
    const after = await ctx.prisma.category.findUniqueOrThrow({ where: { id: cat.id } });
    expect(after.lastSeq).toBe(0);
  });
});
