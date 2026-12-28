import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatWib } from '../../lib/dates.js';
import { findStockDiscrepancies } from '../../lib/reconcile.js';
import { bootstrapApi, type ApiContext, type TestRole } from '../../test/fixtures.js';

const skip = process.env.SKIP_DB_TESTS === '1';

describe.skipIf(skip)('Transaksi stok (integrasi)', () => {
  let ctx: ApiContext;
  let categoryId: number;
  let unitId: number;
  let locA: { id: number; code: string };
  let locB: { id: number; code: string };
  let counter = 0;
  const itemIds: number[] = [];

  const api = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string, role: TestRole) =>
    request(ctx.app)[method](`/api/v1${url}`).set('Authorization', ctx.bearer(role));

  async function newItem(opts: {
    stock?: number;
    min?: number;
    kind?: 'CONSUMABLE' | 'TOOL';
    location?: { id: number };
  }) {
    counter += 1;
    const res = await api('post', '/items', 'PETUGAS').send({
      name: `Trx ${counter} ${ctx.suffix}`,
      categoryId,
      unitId,
      kind: opts.kind ?? 'CONSUMABLE',
      minStock: opts.min ?? 0,
      defaultLocationId: (opts.location ?? locA).id,
      initialStock: opts.stock ?? null,
    });
    expect(res.status).toBe(201);
    itemIds.push(res.body.data.id);
    return { id: res.body.data.id as number, code: res.body.data.code as string, name: res.body.data.name as string };
  }

  const stockOf = async (itemId: number, locationId: number) => {
    const row = await ctx.prisma.stockLevel.findUnique({
      where: { itemId_locationId: { itemId, locationId } },
    });
    return row ? row.quantity.toFixed(3) : '0.000';
  };

  const out = (role: TestRole, lines: unknown[], extra: Record<string, unknown> = {}) =>
    api('post', '/transactions/out', role).send({ purpose: 'HARIAN', lines, ...extra });

  beforeAll(async () => {
    ctx = await bootstrapApi();
    categoryId = (
      await ctx.prisma.category.create({ data: { name: `TrxKat ${ctx.suffix}`, codePrefix: ctx.newPrefix() } })
    ).id;
    unitId = (await ctx.prisma.unit.create({ data: { name: `ut${ctx.suffix}` } })).id;
    locA = await ctx.prisma.location.create({
      data: { code: `TA${ctx.suffix}`.toUpperCase(), name: 'Trx A' },
      select: { id: true, code: true },
    });
    locB = await ctx.prisma.location.create({
      data: { code: `TB${ctx.suffix}`.toUpperCase(), name: 'Trx B' },
      select: { id: true, code: true },
    });
  });
  afterAll(async () => {
    await ctx?.close();
  });

  describe('izin per peran', () => {
    it('menolak tanpa token', async () => {
      expect((await request(ctx.app).post('/api/v1/transactions/out').send({})).status).toBe(401);
      expect((await request(ctx.app).get('/api/v1/transactions')).status).toBe(401);
    });

    it('Anggota tidak boleh masuk, pindah, koreksi, atau ekspor', async () => {
      const item = await newItem({ stock: 5 });
      const inLine = [{ itemId: item.id, locationId: locA.id, quantity: '1' }];
      expect((await api('post', '/transactions/in', 'ANGGOTA').send({ source: 'HIBAH', lines: inLine })).status).toBe(403);
      expect(
        (await api('post', '/transactions/move', 'ANGGOTA').send({
          lines: [{ itemId: item.id, fromLocationId: locA.id, toLocationId: locB.id, quantity: '1' }],
        })).status,
      ).toBe(403);
      expect((await api('post', '/transactions/1/correct', 'ANGGOTA').send({})).status).toBe(403);
      expect((await api('get', '/transactions/export', 'ANGGOTA')).status).toBe(403);
    });

    it('Petugas tidak boleh membuat koreksi; hanya Admin', async () => {
      expect((await api('post', '/transactions/1/correct', 'PETUGAS').send({})).status).toBe(403);
    });

    it('Anggota boleh barang keluar atas nama sendiri, tetapi tidak atas nama orang lain', async () => {
      const item = await newItem({ stock: 20 });
      const line = [{ itemId: item.id, locationId: locA.id, quantity: '2' }];

      const own = await out('ANGGOTA', line);
      expect(own.status).toBe(201);
      const detail = await api('get', `/transactions/${own.body.data.id}`, 'ANGGOTA');
      expect(detail.body.data.actor.id).toBe(ctx.userIds.ANGGOTA);

      const explicitSelf = await out('ANGGOTA', line, { actorId: ctx.userIds.ANGGOTA });
      expect(explicitSelf.status).toBe(201);

      const other = await out('ANGGOTA', line, { actorId: ctx.userIds.PETUGAS });
      expect(other.status).toBe(403);
      expect(other.body.error.code).toBe('FORBIDDEN');
    });

    it('Petugas boleh mencatat keluar atas nama orang lain', async () => {
      const item = await newItem({ stock: 20 });
      const res = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }], {
        actorId: ctx.userIds.ANGGOTA,
      });
      expect(res.status).toBe(201);
      const detail = await api('get', `/transactions/${res.body.data.id}`, 'ADMIN');
      expect(detail.body.data.actor.id).toBe(ctx.userIds.ANGGOTA);
      expect(detail.body.data.createdBy.id).toBe(ctx.userIds.PETUGAS);
    });
  });

  describe('barang masuk (IN)', () => {
    it('menyimpan banyak baris dalam satu transaksi dan menambah stok per lokasi', async () => {
      const a = await newItem({ stock: 5 });
      const b = await newItem({});
      const res = await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'PEMBELIAN',
        referenceNo: 'NOTA-8841',
        note: 'Kiriman toko A',
        lines: [
          { itemId: a.id, locationId: locA.id, quantity: '50' },
          { itemId: a.id, locationId: locB.id, quantity: '2.5' },
          { itemId: b.id, locationId: locB.id, quantity: '120.125' },
        ],
      });
      expect(res.status).toBe(201);
      expect(res.body.data.trxNo).toMatch(/^TRX-\d{8}-\d{4,}$/);
      expect(res.body.data.type).toBe('IN');
      expect(res.body.data.lines).toHaveLength(3);

      expect(await stockOf(a.id, locA.id)).toBe('55.000');
      expect(await stockOf(a.id, locB.id)).toBe('2.500');
      expect(await stockOf(b.id, locB.id)).toBe('120.125');

      const lines = await ctx.prisma.transactionLine.findMany({
        where: { transactionId: res.body.data.id },
        orderBy: { id: 'asc' },
      });
      expect(lines.map((l) => l.balanceAfter.toFixed(3))).toEqual(['55.000', '57.500', '120.125']);
      const header = await ctx.prisma.transaction.findUniqueOrThrow({ where: { id: res.body.data.id } });
      expect(header).toMatchObject({ source: 'PEMBELIAN', referenceNo: 'NOTA-8841', createdById: ctx.userIds.PETUGAS });
    });

    it('tidak menyimpan apa pun bila ada baris tidak valid (atomik)', async () => {
      const a = await newItem({ stock: 5 });
      const before = await ctx.prisma.transaction.count({ where: { lines: { some: { itemId: a.id } } } });
      const res = await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'HIBAH',
        lines: [
          { itemId: a.id, locationId: locA.id, quantity: '10' },
          { itemId: a.id, locationId: 99999999, quantity: '10' },
        ],
      });
      expect(res.status).toBe(422);
      expect(await stockOf(a.id, locA.id)).toBe('5.000');
      expect(await ctx.prisma.transaction.count({ where: { lines: { some: { itemId: a.id } } } })).toBe(before);
    });

    it('menolak alat (TOOL), barang nonaktif, dan waktu di masa depan', async () => {
      const tool = await newItem({ kind: 'TOOL', stock: 1 });
      const toolRes = await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'PEMBELIAN',
        lines: [{ itemId: tool.id, locationId: locA.id, quantity: '1' }],
      });
      expect(toolRes.status).toBe(422);

      const inactive = await newItem({ stock: 1 });
      await api('post', `/items/${inactive.id}/deactivate`, 'ADMIN');
      const inactiveRes = await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'PEMBELIAN',
        lines: [{ itemId: inactive.id, locationId: locA.id, quantity: '1' }],
      });
      expect(inactiveRes.status).toBe(422);

      const normal = await newItem({ stock: 1 });
      const future = await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'PEMBELIAN',
        occurredAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
        lines: [{ itemId: normal.id, locationId: locA.id, quantity: '1' }],
      });
      expect(future.status).toBe(422);
    });
  });

  describe('barang keluar (OUT)', () => {
    it('mengurangi stok, mencatat delta negatif, dan saldo setelah transaksi', async () => {
      const item = await newItem({ stock: 240, min: 100 });
      const res = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '24' }], {
        purpose: 'PROYEK',
        projectNote: 'Rak etalase klien B',
      });
      expect(res.status).toBe(201);
      expect(res.body.data.lines).toEqual([
        { itemId: item.id, locationId: locA.id, delta: '-24.000', balanceAfter: '216.000' },
      ]);
      expect(res.body.data.warnings).toEqual([]);
      expect(await stockOf(item.id, locA.id)).toBe('216.000');
    });

    it('menolak jumlah melebihi stok dengan pesan "Stok hanya tersisa N" dan tidak mengubah apa pun', async () => {
      const item = await newItem({ stock: 5 });
      const res = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '8' }]);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
      expect(res.body.error.message).toMatch(/Stok hanya tersisa 5/);
      expect(res.body.error.details).toMatchObject({ itemId: item.id, available: '5.000' });
      expect(await stockOf(item.id, locA.id)).toBe('5.000');
    });

    it('stok per lokasi dijaga: total cukup tetapi lokasi asal kurang tetap ditolak (OUT-07)', async () => {
      const item = await newItem({ stock: 3 });
      await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'KIRIMAN',
        lines: [{ itemId: item.id, locationId: locB.id, quantity: '10' }],
      });
      const res = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '5' }]);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
      const ok = await out('PETUGAS', [{ itemId: item.id, locationId: locB.id, quantity: '5' }]);
      expect(ok.status).toBe(201);
    });

    it('baris kedua gagal → seluruh transaksi dibatalkan, baris pertama ikut dibatalkan', async () => {
      const first = await newItem({ stock: 10 });
      const second = await newItem({ stock: 1 });
      const before = await ctx.prisma.transaction.count({ where: { lines: { some: { itemId: first.id } } } });
      const res = await out('PETUGAS', [
        { itemId: first.id, locationId: locA.id, quantity: '4' },
        { itemId: second.id, locationId: locA.id, quantity: '2' },
      ]);
      expect(res.status).toBe(422);
      expect(await stockOf(first.id, locA.id)).toBe('10.000');
      expect(await stockOf(second.id, locA.id)).toBe('1.000');
      expect(await ctx.prisma.transaction.count({ where: { lines: { some: { itemId: first.id } } } })).toBe(before);
    });

    it('alat pinjaman ditolak dengan 409 ITEM_IS_TOOL', async () => {
      const tool = await newItem({ kind: 'TOOL', stock: 1 });
      const res = await out('PETUGAS', [{ itemId: tool.id, locationId: locA.id, quantity: '1' }]);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ITEM_IS_TOOL');
      expect(await stockOf(tool.id, locA.id)).toBe('1.000');
    });

    it('header wajib: keperluan, serta proyek/keterangan sesuai keperluan', async () => {
      const item = await newItem({ stock: 5 });
      const lines = [{ itemId: item.id, locationId: locA.id, quantity: '1' }];
      expect((await api('post', '/transactions/out', 'PETUGAS').send({ lines })).status).toBe(422);
      expect((await out('PETUGAS', lines, { purpose: 'PROYEK' })).status).toBe(422);
      expect((await out('PETUGAS', lines, { purpose: 'LAINNYA' })).status).toBe(422);
      expect((await out('PETUGAS', lines, { purpose: 'PROYEK', projectId: 99999999 })).status).toBe(422);
      expect((await out('PETUGAS', lines, { actorId: 99999999 })).status).toBe(422);
      expect(await stockOf(item.id, locA.id)).toBe('5.000');
    });

    it('memberi peringatan saat stok ≤ minimum dan membuat notifikasi sekali saja (OUT-05)', async () => {
      const item = await newItem({ stock: 8, min: 5 });
      const link = `/barang/${item.id}`;

      const first = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '4' }]);
      expect(first.status).toBe(201);
      expect(first.body.data.warnings).toEqual([
        expect.objectContaining({ code: 'BELOW_MIN_STOCK', itemId: item.id }),
      ]);
      const notices = () =>
        ctx.prisma.notification.findMany({ where: { userId: ctx.userIds.ADMIN, link } });
      expect(await notices()).toHaveLength(1);
      expect((await notices())[0]).toMatchObject({ type: 'STOK_MENIPIS', readAt: null });

      const second = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      expect(second.body.data.warnings).toHaveLength(1);
      expect(await notices()).toHaveLength(1);

      const last = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '3' }]);
      expect(last.body.data.warnings[0]).toMatchObject({ code: 'OUT_OF_STOCK' });
      expect((await notices()).map((n) => n.type).sort()).toEqual(['STOK_HABIS', 'STOK_MENIPIS']);
    });
  });

  describe('konkurensi pengurangan stok (BR-03, OUT-04)', () => {
    it('enam pengambilan paralel dari stok 10 (masing-masing 3): tepat tiga berhasil, stok tidak pernah negatif', async () => {
      const item = await newItem({ stock: 10 });
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          out(i % 2 === 0 ? 'PETUGAS' : 'ADMIN', [{ itemId: item.id, locationId: locA.id, quantity: '3' }]),
        ),
      );
      const ok = results.filter((r) => r.status === 201);
      const failed = results.filter((r) => r.status === 422);
      expect(ok).toHaveLength(3);
      expect(failed).toHaveLength(3);
      expect(failed.every((r) => r.body.error.code === 'INSUFFICIENT_STOCK')).toBe(true);
      expect(await stockOf(item.id, locA.id)).toBe('1.000');
    });

    it('dua pengguna mengambil 8 dari stok 10 bersamaan: hanya satu yang berhasil', async () => {
      const item = await newItem({ stock: 10 });
      const line = [{ itemId: item.id, locationId: locA.id, quantity: '8' }];
      const [a, b] = await Promise.all([out('PETUGAS', line), out('ANGGOTA', line)]);
      expect([a.status, b.status].sort()).toEqual([201, 422]);
      expect(await stockOf(item.id, locA.id)).toBe('2.000');
    });

    it('pindah lokasi bolak-balik secara paralel selesai tanpa deadlock dan total tetap', async () => {
      const item = await newItem({ stock: 10 });
      await api('post', '/transactions/in', 'PETUGAS').send({
        source: 'KIRIMAN',
        lines: [{ itemId: item.id, locationId: locB.id, quantity: '10' }],
      });
      const move = (from: number, to: number) =>
        api('post', '/transactions/move', 'PETUGAS').send({
          lines: [{ itemId: item.id, fromLocationId: from, toLocationId: to, quantity: '1' }],
        });
      const results = await Promise.all([
        move(locA.id, locB.id),
        move(locB.id, locA.id),
        move(locA.id, locB.id),
        move(locB.id, locA.id),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
      const total = Number(await stockOf(item.id, locA.id)) + Number(await stockOf(item.id, locB.id));
      expect(total).toBe(20);
    });

    it('nomor transaksi unik pada permintaan paralel', async () => {
      const item = await newItem({ stock: 50 });
      const results = await Promise.all(
        Array.from({ length: 8 }, () => out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }])),
      );
      const numbers = results.map((r) => r.body.data.trxNo as string);
      expect(new Set(numbers).size).toBe(8);
    });
  });

  describe('pindah lokasi (MOVE)', () => {
    it('membuat satu transaksi dua baris (−/+) dengan total yang tidak berubah', async () => {
      const item = await newItem({ stock: 10 });
      const res = await api('post', '/transactions/move', 'PETUGAS').send({
        note: 'Rapikan rak',
        lines: [{ itemId: item.id, fromLocationId: locA.id, toLocationId: locB.id, quantity: '4' }],
      });
      expect(res.status).toBe(201);
      expect(res.body.data.type).toBe('MOVE');
      expect(res.body.data.lines.map((l: { delta: string }) => l.delta)).toEqual(['-4.000', '4.000']);
      expect(res.body.data.lines.map((l: { balanceAfter: string }) => l.balanceAfter)).toEqual(['10.000', '10.000']);
      expect(await stockOf(item.id, locA.id)).toBe('6.000');
      expect(await stockOf(item.id, locB.id)).toBe('4.000');
    });

    it('menolak pindah melebihi stok asal atau ke lokasi yang sama', async () => {
      const item = await newItem({ stock: 3 });
      const tooMany = await api('post', '/transactions/move', 'PETUGAS').send({
        lines: [{ itemId: item.id, fromLocationId: locA.id, toLocationId: locB.id, quantity: '9' }],
      });
      expect(tooMany.status).toBe(422);
      expect(tooMany.body.error.code).toBe('INSUFFICIENT_STOCK');
      const same = await api('post', '/transactions/move', 'PETUGAS').send({
        lines: [{ itemId: item.id, fromLocationId: locA.id, toLocationId: locA.id, quantity: '1' }],
      });
      expect(same.status).toBe(422);
      expect(await stockOf(item.id, locA.id)).toBe('3.000');
    });
  });

  describe('koreksi (ADJUST)', () => {
    it('membuat transaksi ADJUST baru yang menaut ke transaksi asal tanpa mengubahnya (BR-02)', async () => {
      const item = await newItem({ stock: 100 });
      const original = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '24' }]);
      const originalId = original.body.data.id as number;
      const linesBefore = await ctx.prisma.transactionLine.findMany({ where: { transactionId: originalId } });

      const res = await api('post', `/transactions/${originalId}/correct`, 'ADMIN').send({
        reason: 'Salah input jumlah, seharusnya 20 bukan 24',
        lines: [{ itemId: item.id, locationId: locA.id, delta: '4' }],
      });
      expect(res.status).toBe(201);
      expect(res.body.data.type).toBe('ADJUST');
      expect(await stockOf(item.id, locA.id)).toBe('80.000');

      const linesAfter = await ctx.prisma.transactionLine.findMany({ where: { transactionId: originalId } });
      expect(linesAfter).toEqual(linesBefore);

      const header = await ctx.prisma.transaction.findUniqueOrThrow({ where: { id: res.body.data.id } });
      expect(header).toMatchObject({
        correctsId: originalId,
        reason: 'Salah input jumlah, seharusnya 20 bukan 24',
        createdById: ctx.userIds.ADMIN,
      });

      const detail = await api('get', `/transactions/${originalId}`, 'ADMIN');
      expect(detail.body.data.correctedBy).toEqual([
        expect.objectContaining({ id: res.body.data.id, reason: expect.stringContaining('Salah input') }),
      ]);
      const list = await api('get', `/transactions?itemId=${item.id}&type=OUT`, 'ADMIN');
      expect(list.body.data[0].correctedByCount).toBe(1);
    });

    it('alasan wajib, baris harus ada pada transaksi asal, dan koreksi tidak boleh membuat stok negatif', async () => {
      const item = await newItem({ stock: 30 });
      const other = await newItem({ stock: 30 });
      const original = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '10' }]);
      const url = `/transactions/${original.body.data.id}/correct`;
      const line = { itemId: item.id, locationId: locA.id, delta: '1' };

      expect((await api('post', url, 'ADMIN').send({ lines: [line] })).status).toBe(422);
      expect((await api('post', url, 'ADMIN').send({ reason: 'x', lines: [line] })).status).toBe(422);
      const foreign = await api('post', url, 'ADMIN').send({
        reason: 'Barang tidak terkait',
        lines: [{ itemId: other.id, locationId: locA.id, delta: '1' }],
      });
      expect(foreign.status).toBe(422);
      const negative = await api('post', url, 'ADMIN').send({
        reason: 'Terlalu banyak dikurangi',
        lines: [{ ...line, delta: '-999' }],
      });
      expect(negative.status).toBe(422);
      expect(negative.body.error.code).toBe('INSUFFICIENT_STOCK');
      expect((await api('post', '/transactions/99999999/correct', 'ADMIN').send({ reason: 'Tidak ada', lines: [line] })).status).toBe(404);
      expect(await stockOf(item.id, locA.id)).toBe('20.000');
    });
  });

  describe('riwayat', () => {
    it('menyaring menurut jenis, barang, lokasi, tanggal, dan pencarian bebas', async () => {
      const item = await newItem({ stock: 10 });
      const o = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      const today = formatWib(new Date()).slice(0, 10);

      const byItem = await api('get', `/transactions?itemId=${item.id}`, 'ADMIN');
      expect(byItem.body.meta.total).toBe(2); // OPENING + OUT
      expect(byItem.body.data[0].id).toBe(o.body.data.id); // terbaru lebih dulu
      expect(byItem.body.data[0].lines[0]).toMatchObject({ itemCode: item.code, locationCode: locA.code, delta: '-1.000' });

      const byType = await api('get', `/transactions?itemId=${item.id}&type=OPENING`, 'ADMIN');
      expect(byType.body.data.map((t: { type: string }) => t.type)).toEqual(['OPENING']);

      const byLocation = await api('get', `/transactions?itemId=${item.id}&locationId=${locB.id}`, 'ADMIN');
      expect(byLocation.body.meta.total).toBe(0);

      expect((await api('get', `/transactions?itemId=${item.id}&from=${today}&to=${today}`, 'ADMIN')).body.meta.total).toBe(2);
      expect((await api('get', `/transactions?itemId=${item.id}&to=2020-01-01`, 'ADMIN')).body.meta.total).toBe(0);

      const byNo = await api('get', `/transactions?q=${o.body.data.trxNo}`, 'ADMIN');
      expect(byNo.body.data.map((t: { id: number }) => t.id)).toEqual([o.body.data.id]);
      expect((await api('get', `/transactions?q=${item.code}&itemId=${item.id}`, 'ADMIN')).body.meta.total).toBe(2);
    });

    it('memaginasi dan memvalidasi parameter', async () => {
      const item = await newItem({ stock: 10 });
      for (let i = 0; i < 3; i += 1) await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      const page = await api('get', `/transactions?itemId=${item.id}&pageSize=2&page=2`, 'ADMIN');
      expect(page.body.meta).toEqual({ page: 2, pageSize: 2, total: 4, totalPages: 2 });
      expect(page.body.data).toHaveLength(2);
      expect((await api('get', '/transactions?type=HAPUS', 'ADMIN')).status).toBe(422);
      expect((await api('get', '/transactions?pageSize=9999', 'ADMIN')).status).toBe(422);
    });

    it('Anggota hanya melihat transaksi miliknya (HIST-08)', async () => {
      const item = await newItem({ stock: 30 });
      const mine = await out('ANGGOTA', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      const others = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);

      const list = await api('get', `/transactions?itemId=${item.id}`, 'ANGGOTA');
      expect(list.body.data.map((t: { id: number }) => t.id)).toEqual([mine.body.data.id]);
      expect((await api('get', `/transactions/${others.body.data.id}`, 'ANGGOTA')).status).toBe(404);
      expect((await api('get', `/transactions/${mine.body.data.id}`, 'ANGGOTA')).status).toBe(200);

      const history = await api('get', `/items/${item.id}/history`, 'ANGGOTA');
      expect(history.body.data).toHaveLength(1);
      const fullHistory = await api('get', `/items/${item.id}/history`, 'PETUGAS');
      expect(fullHistory.body.data).toHaveLength(3);
    });

    it('riwayat barang memuat saldo setelah tiap transaksi, terbaru lebih dulu', async () => {
      const item = await newItem({ stock: 10 });
      await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '4' }]);
      const res = await api('get', `/items/${item.id}/history`, 'ADMIN');
      expect(res.status).toBe(200);
      expect(res.body.data.map((h: { type: string; delta: string; balanceAfter: string }) => [h.type, h.delta, h.balanceAfter])).toEqual([
        ['OUT', '-4.000', '6.000'],
        ['OPENING', '10.000', '10.000'],
      ]);
      expect((await api('get', '/items/99999999/history', 'ADMIN')).status).toBe(404);
    });
  });

  describe('ekspor riwayat', () => {
    it('mengunduh CSV mengikuti filter; Anggota ditolak; xlsx/pdf belum didukung', async () => {
      const item = await newItem({ stock: 10 });
      await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '2' }]);

      const res = await api('get', `/transactions/export?itemId=${item.id}`, 'PETUGAS');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toMatch(/attachment; filename="riwayat-\d{8}\.csv"/);
      expect(res.text.startsWith('\uFEFF')).toBe(true);
      const rows = res.text.trim().split('\r\n');
      expect(rows[0]).toContain('No. Transaksi');
      expect(rows).toHaveLength(3); // header + OPENING + OUT
      expect(rows.some((r) => r.includes(item.code) && r.includes('-2.000') && r.includes('Keluar'))).toBe(true);

      expect((await api('get', '/transactions/export', 'ANGGOTA')).status).toBe(403);
      expect((await api('get', '/transactions/export?format=xlsx', 'ADMIN')).status).toBe(422);
      expect((await api('get', '/transactions/export?format=pdf', 'ADMIN')).status).toBe(422);
    });
  });

  describe('transaksi tidak dapat diubah atau dihapus (BR-01, HIST-03)', () => {
    it('API tidak menyediakan ubah/hapus', async () => {
      const item = await newItem({ stock: 5 });
      const o = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      for (const method of ['patch', 'put', 'delete'] as const) {
        expect((await api(method, `/transactions/${o.body.data.id}`, 'ADMIN')).status).toBe(404);
      }
    });

    it('database memblokir UPDATE dan DELETE pada transaksi dan barisnya', async () => {
      const item = await newItem({ stock: 5 });
      const o = await out('PETUGAS', [{ itemId: item.id, locationId: locA.id, quantity: '1' }]);
      const id = o.body.data.id as number;
      await expect(ctx.prisma.transaction.update({ where: { id }, data: { note: 'diubah' } })).rejects.toThrow();
      await expect(ctx.prisma.transaction.delete({ where: { id } })).rejects.toThrow();
      await expect(
        ctx.prisma.transactionLine.updateMany({ where: { transactionId: id }, data: { note: 'diubah' } }),
      ).rejects.toThrow();
      await expect(ctx.prisma.transactionLine.deleteMany({ where: { transactionId: id } })).rejects.toThrow();
    });
  });

  describe('scan QR', () => {
    it('mengurai ITM:, kode polos, dan LOC: serta menyusun aksi menurut peran dan kondisi', async () => {
      const item = await newItem({ stock: 5 });

      const asPetugas = await api('get', `/scan/resolve?code=${encodeURIComponent(`ITM:${item.code}`)}`, 'PETUGAS');
      expect(asPetugas.status).toBe(200);
      expect(asPetugas.body.data.type).toBe('ITEM');
      expect(asPetugas.body.data.item.id).toBe(item.id);
      expect(asPetugas.body.data.allowedActions).toEqual(['OUT', 'DETAIL', 'IN', 'MOVE']);

      const asAnggota = await api('get', `/scan/resolve?code=${item.code.toLowerCase()}`, 'ANGGOTA');
      expect(asAnggota.body.data.allowedActions).toEqual(['OUT', 'DETAIL']);

      const location = await api('get', `/scan/resolve?code=${encodeURIComponent(`LOC:${locA.code}`)}`, 'ANGGOTA');
      expect(location.body.data.type).toBe('LOCATION');
      expect(location.body.data.location.code).toBe(locA.code);
      expect(location.body.data.allowedActions).toEqual([]);
    });

    it('alat tidak mendapat aksi Keluar; kode tak dikenal → 404', async () => {
      const tool = await newItem({ kind: 'TOOL', stock: 1 });
      const res = await api('get', `/scan/resolve?code=${encodeURIComponent(`ITM:${tool.code}`)}`, 'PETUGAS');
      expect(res.body.data.allowedActions).toEqual(['DETAIL', 'MOVE']);
      const unknown = await api('get', '/scan/resolve?code=ITM:TIDAK-ADA-9999', 'PETUGAS');
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe('NOT_FOUND');
      expect((await api('get', '/scan/resolve', 'PETUGAS')).status).toBe(422);
    });
  });

  describe('pemilih pengguna', () => {
    it('Admin/Petugas mendapat daftar ringkas pengguna aktif; Anggota ditolak', async () => {
      const res = await api('get', `/users?q=${ctx.suffix}`, 'PETUGAS');
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(3);
      expect(Object.keys(res.body.data[0]).sort()).toEqual(['id', 'name', 'role']);
      expect((await api('get', '/users', 'ANGGOTA')).status).toBe(403);
    });
  });

  describe('rekonsiliasi', () => {
    it('SUM(delta) per barang-lokasi = StockLevel dan saldo terakhir = total, untuk semua barang uji', async () => {
      const problems = await findStockDiscrepancies(ctx.prisma, { itemIds });
      expect(problems).toEqual([]);
    });
  });
});
