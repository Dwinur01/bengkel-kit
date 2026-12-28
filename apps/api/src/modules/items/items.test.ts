import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { trxDateKey } from '../../lib/stock.js';
import { bootstrapApi, makePng, type ApiContext, type TestRole } from '../../test/fixtures.js';

const skip = process.env.SKIP_DB_TESTS === '1';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe.skipIf(skip)('Barang (integrasi)', () => {
  let ctx: ApiContext;
  let categoryId: number;
  let prefix: string;
  let unitId: number;
  let locA: { id: number; code: string };
  let locB: { id: number; code: string };
  const createdItemIds: number[] = [];

  const api = (method: 'get' | 'post' | 'patch', url: string, role: TestRole) =>
    request(ctx.app)[method](`/api/v1${url}`).set('Authorization', ctx.bearer(role));

  async function createItem(body: Record<string, unknown>, role: TestRole = 'PETUGAS') {
    const res = await api('post', '/items', role).send({ categoryId, unitId, ...body });
    if (res.status === 201) createdItemIds.push(res.body.data.id as number);
    return res;
  }

  beforeAll(async () => {
    ctx = await bootstrapApi();
    prefix = ctx.newPrefix();
    const cat = await ctx.prisma.category.create({
      data: { name: `Kategori ${ctx.suffix}`, codePrefix: prefix },
    });
    categoryId = cat.id;
    unitId = (await ctx.prisma.unit.create({ data: { name: `un${ctx.suffix}` } })).id;
    locA = await ctx.prisma.location.create({
      data: { code: `IA${ctx.suffix}`.toUpperCase(), name: 'Lokasi A' },
      select: { id: true, code: true },
    });
    locB = await ctx.prisma.location.create({
      data: { code: `IB${ctx.suffix}`.toUpperCase(), name: 'Lokasi B' },
      select: { id: true, code: true },
    });
  });
  afterAll(async () => {
    await ctx?.close();
  });

  describe('izin per peran', () => {
    it('menolak tanpa token', async () => {
      expect((await request(ctx.app).get('/api/v1/items')).status).toBe(401);
      expect((await request(ctx.app).post('/api/v1/items').send({})).status).toBe(401);
    });

    it('Anggota hanya boleh membaca; Petugas/Admin boleh menulis; hanya Admin menonaktifkan', async () => {
      const made = await createItem({ name: `Izin ${ctx.suffix}` });
      expect(made.status).toBe(201);
      const id = made.body.data.id as number;

      expect((await api('get', '/items', 'ANGGOTA')).status).toBe(200);
      expect((await api('get', `/items/${id}`, 'ANGGOTA')).status).toBe(200);
      expect((await createItem({ name: 'Ditolak' }, 'ANGGOTA')).status).toBe(403);
      expect((await api('patch', `/items/${id}`, 'ANGGOTA').send({ name: 'Ubah X' })).status).toBe(403);
      expect((await api('get', '/items/check-code?code=ABC', 'ANGGOTA')).status).toBe(403);
      expect((await api('get', `/items/${id}/qr`, 'ANGGOTA')).status).toBe(403);
      expect((await api('post', `/items/${id}/photo`, 'ANGGOTA')).status).toBe(403);

      expect((await api('patch', `/items/${id}`, 'PETUGAS').send({ name: `Diubah ${ctx.suffix}` })).status).toBe(200);
      expect((await api('post', `/items/${id}/deactivate`, 'PETUGAS')).status).toBe(403);
      expect((await api('post', `/items/${id}/deactivate`, 'ADMIN')).status).toBe(200);
    });
  });

  describe('kode barang', () => {
    it('membuat kode otomatis PREFIKS-NNNN berurutan per kategori', async () => {
      const cat = await ctx.prisma.category.create({
        data: { name: `Urut ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
      });
      const one = await createItem({ name: `Urut satu ${ctx.suffix}`, categoryId: cat.id });
      const two = await createItem({ name: `Urut dua ${ctx.suffix}`, categoryId: cat.id });
      expect(one.body.data.code).toBe(`${cat.codePrefix}-0001`);
      expect(two.body.data.code).toBe(`${cat.codePrefix}-0002`);
    });

    it('kode manual disimpan huruf besar; kode ganda (beda huruf besar-kecil) → 409 CODE_TAKEN', async () => {
      const code = `${prefix}-9001`;
      const first = await createItem({ name: `Manual ${ctx.suffix}`, code: code.toLowerCase() });
      expect(first.status).toBe(201);
      expect(first.body.data.code).toBe(code);

      const dup = await createItem({ name: `Manual ganda ${ctx.suffix}`, code });
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('CODE_TAKEN');
    });

    it('keunikan tidak peka huruf besar-kecil juga dijaga database (BR-05)', async () => {
      const upper = `CI-${ctx.suffix}`.toUpperCase();
      const base = { name: 'Uji collation', categoryId, unitId };
      await ctx.prisma.item.create({ data: { ...base, code: upper } });
      await expect(ctx.prisma.item.create({ data: { ...base, code: upper.toLowerCase() } })).rejects.toMatchObject({
        code: 'P2002',
      });
    });

    it('kode otomatis melewati kode manual yang sudah memakai nomor berikutnya', async () => {
      const cat = await ctx.prisma.category.create({
        data: { name: `Lompat ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
      });
      await createItem({ name: `Manual awal ${ctx.suffix}`, categoryId: cat.id, code: `${cat.codePrefix}-0001` });
      const auto = await createItem({ name: `Otomatis ${ctx.suffix}`, categoryId: cat.id });
      expect(auto.body.data.code).toBe(`${cat.codePrefix}-0002`);
    });

    it('check-code melaporkan ketersediaan, dengan excludeId untuk barang yang sedang diedit', async () => {
      const code = `${prefix}-9002`;
      const made = await createItem({ name: `Cek kode ${ctx.suffix}`, code });
      const id = made.body.data.id as number;

      const taken = await api('get', `/items/check-code?code=${code.toLowerCase()}`, 'PETUGAS');
      expect(taken.body.data.available).toBe(false);
      const own = await api('get', `/items/check-code?code=${code}&excludeId=${id}`, 'PETUGAS');
      expect(own.body.data.available).toBe(true);
      const free = await api('get', `/items/check-code?code=${prefix}-9003`, 'PETUGAS');
      expect(free.body.data.available).toBe(true);
      expect((await api('get', '/items/check-code', 'PETUGAS')).status).toBe(422);
    });

    it('dua pembuatan paralel di kategori yang sama menghasilkan kode berbeda', async () => {
      const cat = await ctx.prisma.category.create({
        data: { name: `Paralel ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
      });
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          createItem({ name: `Paralel ${i} ${ctx.suffix}`, categoryId: cat.id }),
        ),
      );
      expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
      const codes = results.map((r) => r.body.data.code as string).sort();
      expect(new Set(codes).size).toBe(5);
      expect(codes).toEqual([1, 2, 3, 4, 5].map((n) => `${cat.codePrefix}-000${n}`));
    });
  });

  describe('stok awal sebagai transaksi OPENING', () => {
    it('membuat tepat satu transaksi OPENING dengan nomor, StockLevel, dan balanceAfter yang benar', async () => {
      const res = await createItem({
        name: `Stok awal ${ctx.suffix}`,
        minStock: 10,
        defaultLocationId: locA.id,
        initialStock: 50,
      });
      expect(res.status).toBe(201);
      const itemId = res.body.data.id as number;
      expect(res.body.data.totalStock).toBe('50.000');
      expect(res.body.data.stockStatus).toBe('AMAN');
      expect(res.body.data.stocks).toEqual([
        expect.objectContaining({ locationId: locA.id, quantity: '50.000' }),
      ]);

      const lines = await ctx.prisma.transactionLine.findMany({
        where: { itemId },
        include: { transaction: true },
      });
      expect(lines).toHaveLength(1);
      const line = lines[0]!;
      expect(line.transaction.type).toBe('OPENING');
      expect(line.transaction.createdById).toBe(ctx.userIds.PETUGAS);
      expect(line.transaction.trxNo).toMatch(/^TRX-\d{8}-\d{4,}$/);
      expect(line.transaction.trxNo.split('-')[1]).toBe(trxDateKey(line.transaction.occurredAt));
      expect(line.locationId).toBe(locA.id);
      expect(line.delta.toFixed(3)).toBe('50.000');
      expect(line.balanceAfter.toFixed(3)).toBe('50.000');
    });

    it('nomor transaksi berurutan dan tidak ganda', async () => {
      const a = await createItem({ name: `Nomor A ${ctx.suffix}`, defaultLocationId: locA.id, initialStock: 1 });
      const b = await createItem({ name: `Nomor B ${ctx.suffix}`, defaultLocationId: locA.id, initialStock: 1 });
      const trx = await ctx.prisma.transaction.findMany({
        where: { lines: { some: { itemId: { in: [a.body.data.id, b.body.data.id] } } } },
        orderBy: { id: 'asc' },
      });
      expect(trx).toHaveLength(2);
      const seq = trx.map((t) => Number(t.trxNo.split('-')[2]));
      expect(seq[1]).toBeGreaterThan(seq[0]!);
    });

    it('tanpa stok awal tidak ada transaksi; barang berstatus Habis', async () => {
      const res = await createItem({ name: `Tanpa stok ${ctx.suffix}`, minStock: 5 });
      expect(res.status).toBe(201);
      expect(res.body.data.totalStock).toBe('0.000');
      expect(res.body.data.stockStatus).toBe('HABIS');
      expect(await ctx.prisma.transactionLine.count({ where: { itemId: res.body.data.id } })).toBe(0);

      const zero = await createItem({ name: `Stok nol ${ctx.suffix}`, initialStock: 0 });
      expect(zero.status).toBe(201);
      expect(await ctx.prisma.transactionLine.count({ where: { itemId: zero.body.data.id } })).toBe(0);
    });

    it('stok awal wajib disertai lokasi yang aktif', async () => {
      const noLoc = await createItem({ name: `Tanpa lokasi ${ctx.suffix}`, initialStock: 5 });
      expect(noLoc.status).toBe(422);
      expect(await ctx.prisma.item.count({ where: { name: `Tanpa lokasi ${ctx.suffix}` } })).toBe(0);

      const off = await ctx.prisma.location.create({
        data: { code: `NF${ctx.suffix}`.toUpperCase(), name: 'Nonaktif', isActive: false },
      });
      const inactive = await createItem({
        name: `Lokasi nonaktif ${ctx.suffix}`,
        defaultLocationId: off.id,
        initialStock: 5,
      });
      expect(inactive.status).toBe(422);
    });

    it('alat (TOOL) hanya boleh stok awal 1', async () => {
      const tooMany = await createItem({
        name: `Bor ${ctx.suffix}`,
        kind: 'TOOL',
        defaultLocationId: locB.id,
        initialStock: 2,
      });
      expect(tooMany.status).toBe(422);
      const ok = await createItem({
        name: `Bor satu ${ctx.suffix}`,
        kind: 'TOOL',
        defaultLocationId: locB.id,
        initialStock: 1,
      });
      expect(ok.status).toBe(201);
      expect(ok.body.data.totalStock).toBe('1.000');
    });

    it('mendukung jumlah pecahan hingga 3 desimal dan menolak lebih dari itu (BR-10)', async () => {
      const ok = await createItem({
        name: `Pecahan ${ctx.suffix}`,
        defaultLocationId: locA.id,
        initialStock: '2.125',
      });
      expect(ok.status).toBe(201);
      expect(ok.body.data.totalStock).toBe('2.125');
      const bad = await createItem({ name: `Pecahan salah ${ctx.suffix}`, defaultLocationId: locA.id, initialStock: '1.2345' });
      expect(bad.status).toBe(422);
    });

    it('referensi kategori/satuan yang tidak ada → 422', async () => {
      expect((await createItem({ name: `Tanpa kategori ${ctx.suffix}`, categoryId: 99999999 })).status).toBe(422);
      expect((await createItem({ name: `Tanpa satuan ${ctx.suffix}`, unitId: 99999999 })).status).toBe(422);
    });
  });

  describe('PATCH barang (BR-04: stok tidak bisa diubah langsung)', () => {
    it.each([{ quantity: 5 }, { initialStock: 5 }, { totalStock: '5.000' }, { stocks: [] }])(
      'menolak field stok %o dengan 422',
      async (stockField) => {
        const made = await createItem({ name: `Patch ${Math.random()} ${ctx.suffix}` });
        const res = await api('patch', `/items/${made.body.data.id}`, 'ADMIN').send({ name: 'Nama baru', ...stockField });
        expect(res.status).toBe(422);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      },
    );

    it('mengubah data biasa tanpa menyentuh stok', async () => {
      const made = await createItem({
        name: `Ubah data ${ctx.suffix}`,
        defaultLocationId: locA.id,
        initialStock: 20,
      });
      const id = made.body.data.id as number;
      const res = await api('patch', `/items/${id}`, 'PETUGAS').send({
        name: `Nama baru ${ctx.suffix}`,
        minStock: 30,
        description: 'Deskripsi',
        price: '12500.50',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        name: `Nama baru ${ctx.suffix}`,
        minStock: '30.000',
        description: 'Deskripsi',
        price: '12500.50',
        totalStock: '20.000',
        stockStatus: 'MENIPIS',
      });
      expect(await ctx.prisma.transactionLine.count({ where: { itemId: id } })).toBe(1);
    });

    it('mengganti kode ke yang sudah dipakai → 409; 404 untuk id tak dikenal', async () => {
      const a = await createItem({ name: `Kode A ${ctx.suffix}`, code: `${prefix}-9100` });
      const b = await createItem({ name: `Kode B ${ctx.suffix}`, code: `${prefix}-9101` });
      const res = await api('patch', `/items/${b.body.data.id}`, 'ADMIN').send({ code: a.body.data.code });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CODE_TAKEN');
      expect((await api('patch', '/items/99999999', 'ADMIN').send({ name: 'Tidak ada' })).status).toBe(404);
      expect((await api('get', '/items/99999999', 'ANGGOTA')).status).toBe(404);
    });
  });

  describe('daftar barang', () => {
    let listCat: number;
    const ids: Record<string, number> = {};
    const name = (label: string) => `${label} ${ctx.suffix}`;

    beforeAll(async () => {
      listCat = (
        await ctx.prisma.category.create({ data: { name: `Daftar ${ctx.suffix}`, codePrefix: ctx.newPrefix() } })
      ).id;
      const make = async (key: string, body: Record<string, unknown>) => {
        const res = await createItem({ categoryId: listCat, ...body });
        expect(res.status).toBe(201);
        ids[key] = res.body.data.id as number;
      };
      await make('alfa', { name: name('Alfa Baut'), minStock: 10, defaultLocationId: locA.id, initialStock: 50 });
      await make('bravo', { name: name('Bravo Mur'), minStock: 10, defaultLocationId: locA.id, initialStock: 10 });
      await make('charlie', { name: name('Charlie Ring'), minStock: 5 });
      await make('delta', {
        name: name('Delta Bor'),
        kind: 'TOOL',
        minStock: 0,
        defaultLocationId: locB.id,
        initialStock: 1,
      });
    });

    const list = async (query: string, role: TestRole = 'ANGGOTA') => {
      const res = await api('get', `/items?categoryId=${listCat}${query}`, role);
      expect(res.status).toBe(200);
      return res;
    };
    const idsOf = (res: request.Response) => res.body.data.map((i: { id: number }) => i.id) as number[];

    it('mengembalikan data, paginasi, dan status stok', async () => {
      const res = await list('');
      expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 4, totalPages: 1 });
      const bravo = res.body.data.find((i: { id: number }) => i.id === ids.bravo);
      expect(bravo).toMatchObject({
        totalStock: '10.000',
        minStock: '10.000',
        stockStatus: 'MENIPIS',
        unit: { id: unitId },
        defaultLocation: { id: locA.id, code: locA.code },
      });
    });

    it('menyaring berdasarkan status stok (Aman/Menipis/Habis)', async () => {
      expect(idsOf(await list('&stockStatus=MENIPIS'))).toEqual([ids.bravo]);
      expect(idsOf(await list('&stockStatus=HABIS'))).toEqual([ids.charlie]);
      expect(idsOf(await list('&stockStatus=AMAN')).sort()).toEqual([ids.alfa, ids.delta].sort());
    });

    it('menyaring berdasarkan jenis dan lokasi', async () => {
      expect(idsOf(await list('&kind=TOOL'))).toEqual([ids.delta]);
      expect(idsOf(await list(`&locationId=${locB.id}`))).toEqual([ids.delta]);
      expect(idsOf(await list(`&locationId=${locA.id}`)).sort()).toEqual([ids.alfa, ids.bravo].sort());
    });

    it('mencari berdasarkan nama, kode, dan lokasi', async () => {
      expect(idsOf(await list('&q=bravo'))).toEqual([ids.bravo]);
      const delta = await ctx.prisma.item.findUniqueOrThrow({ where: { id: ids.delta! } });
      expect(idsOf(await list(`&q=${delta.code.toLowerCase()}`))).toEqual([ids.delta]);
      expect(idsOf(await list(`&q=${locB.code}`))).toEqual([ids.delta]);
      expect(idsOf(await list('&q=tidak-ada-barang-ini'))).toEqual([]);
    });

    it('mengurutkan dan memaginasi', async () => {
      expect(idsOf(await list('&sort=-name'))).toEqual([ids.delta, ids.charlie, ids.bravo, ids.alfa]);
      expect(idsOf(await list('&sort=name'))).toEqual([ids.alfa, ids.bravo, ids.charlie, ids.delta]);

      const page2 = await list('&pageSize=3&page=2');
      expect(page2.body.meta).toEqual({ page: 2, pageSize: 3, total: 4, totalPages: 2 });
      expect(page2.body.data).toHaveLength(1);
    });

    it('menolak urutan di luar daftar putih dan parameter tidak valid dengan 422', async () => {
      expect((await api('get', '/items?sort=quantity', 'ANGGOTA')).status).toBe(422);
      expect((await api('get', '/items?pageSize=1000', 'ANGGOTA')).status).toBe(422);
      expect((await api('get', '/items?stockStatus=BANYAK', 'ANGGOTA')).status).toBe(422);
    });

    it('barang nonaktif disembunyikan secara bawaan dan tampil dengan isActive=all', async () => {
      expect((await api('post', `/items/${ids.charlie}/deactivate`, 'ADMIN')).status).toBe(200);
      expect(idsOf(await list('')).includes(ids.charlie!)).toBe(false);
      expect(idsOf(await list('&isActive=all')).includes(ids.charlie!)).toBe(true);
      expect(idsOf(await list('&isActive=false'))).toEqual([ids.charlie]);
    });
  });

  describe('foto barang (ITEM-12)', () => {
    let itemId: number;

    beforeAll(async () => {
      const res = await createItem({ name: `Foto ${ctx.suffix}` });
      itemId = res.body.data.id as number;
    });

    it('menolak berkas palsu berekstensi gambar, berkas terlalu besar, dan permintaan tanpa berkas', async () => {
      const fake = await api('post', `/items/${itemId}/photo`, 'PETUGAS').attach('photo', Buffer.from('bukan gambar'), {
        filename: 'palsu.jpg',
        contentType: 'image/jpeg',
      });
      expect(fake.status).toBe(422);

      const big = await api('post', `/items/${itemId}/photo`, 'PETUGAS').attach(
        'photo',
        Buffer.alloc(5 * 1024 * 1024 + 1),
        { filename: 'besar.png', contentType: 'image/png' },
      );
      expect(big.status).toBe(422);
      expect(big.body.error.message).toContain('maksimal');

      expect((await api('post', `/items/${itemId}/photo`, 'PETUGAS')).status).toBe(422);
      expect((await api('post', '/items/99999999/photo', 'PETUGAS').attach('photo', await makePng(), 'a.png')).status).toBe(404);
      expect((await ctx.prisma.item.findUniqueOrThrow({ where: { id: itemId } })).photoUrl).toBeNull();
    });

    it('menyimpan foto terkompres, menyajikannya, dan menghapus berkas lama saat diganti', async () => {
      const first = await api('post', `/items/${itemId}/photo`, 'PETUGAS').attach('photo', await makePng(2000, 1500), {
        filename: 'asli.png',
        contentType: 'image/png',
      });
      expect(first.status).toBe(200);
      const url1 = first.body.data.photoUrl as string;
      expect(url1).toMatch(/^\/uploads\/items\/[0-9a-f-]{36}\.webp$/);
      expect(url1).not.toContain('asli');
      const file1 = path.join(ctx.uploadDir, 'items', path.basename(url1));
      await expect(fs.stat(file1)).resolves.toBeTruthy();

      const served = await request(ctx.app).get(url1);
      expect(served.status).toBe(200);
      expect(served.headers['content-type']).toContain('image/webp');
      expect(served.headers['x-content-type-options']).toBe('nosniff');
      expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');

      const second = await api('post', `/items/${itemId}/photo`, 'ADMIN').attach('photo', await makePng(), 'baru.png');
      expect(second.status).toBe(200);
      const url2 = second.body.data.photoUrl as string;
      expect(url2).not.toBe(url1);
      await expect(fs.stat(file1)).rejects.toThrow();
      await expect(fs.stat(path.join(ctx.uploadDir, 'items', path.basename(url2)))).resolves.toBeTruthy();
    });
  });

  describe('QR barang', () => {
    it('Admin/Petugas mendapat PNG atau SVG; unduhan memakai nama berkas aman', async () => {
      const made = await createItem({ name: `QR ${ctx.suffix}` });
      const { id, code } = made.body.data as { id: number; code: string };

      const png = await api('get', `/items/${id}/qr`, 'PETUGAS');
      expect(png.status).toBe(200);
      expect(png.headers['content-type']).toContain('image/png');
      expect((png.body as Buffer).subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);

      const svg = await api('get', `/items/${id}/qr?format=svg`, 'ADMIN');
      expect(svg.headers['content-type']).toContain('image/svg+xml');
      expect(svg.text).toContain('<svg');

      const dl = await api('get', `/items/${id}/qr?download=1`, 'ADMIN');
      expect(dl.headers['content-disposition']).toContain(`QR-${code}.png`);

      expect((await api('get', `/items/${id}/qr?format=gif`, 'ADMIN')).status).toBe(422);
      expect((await api('get', '/items/99999999/qr', 'ADMIN')).status).toBe(404);
    });
  });

  describe('rekonsiliasi', () => {
    it('SUM(delta) transaksi setiap barang sama dengan total StockLevel', async () => {
      const lineSums = await ctx.prisma.transactionLine.groupBy({
        by: ['itemId'],
        where: { itemId: { in: createdItemIds } },
        _sum: { delta: true },
      });
      const stockSums = await ctx.prisma.stockLevel.groupBy({
        by: ['itemId'],
        where: { itemId: { in: createdItemIds } },
        _sum: { quantity: true },
      });
      expect(lineSums.length).toBeGreaterThan(0);
      const stockByItem = new Map(stockSums.map((s) => [s.itemId, s._sum.quantity?.toFixed(3)]));
      for (const row of lineSums) {
        expect(stockByItem.get(row.itemId)).toBe(row._sum.delta?.toFixed(3));
      }
    });

    it('tidak ada endpoint ubah/hapus untuk transaksi (BR-01)', async () => {
      for (const method of ['patch', 'put', 'delete'] as const) {
        const res = await request(ctx.app)[method]('/api/v1/transactions/1').set('Authorization', ctx.bearer('ADMIN'));
        expect(res.status).toBe(404);
      }
    });
  });
});
