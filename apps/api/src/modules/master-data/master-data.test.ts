import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootstrapApi, type ApiContext } from '../../test/fixtures.js';

const skip = process.env.SKIP_DB_TESTS === '1';

describe.skipIf(skip)('Kategori, satuan, proyek (integrasi)', () => {
  let ctx: ApiContext;
  const api = (method: 'get' | 'post' | 'patch', url: string, role?: 'ADMIN' | 'PETUGAS' | 'ANGGOTA') => {
    const req = request(ctx.app)[method](`/api/v1${url}`);
    return role ? req.set('Authorization', ctx.bearer(role)) : req;
  };

  beforeAll(async () => {
    ctx = await bootstrapApi();
  });
  afterAll(async () => {
    await ctx?.close();
  });

  it('menolak permintaan tanpa token', async () => {
    for (const url of ['/categories', '/units', '/projects']) {
      expect((await api('get', url)).status).toBe(401);
    }
  });

  describe('kategori', () => {
    it('semua peran boleh membaca; hanya Admin boleh menambah dan mengubah', async () => {
      expect((await api('get', '/categories', 'ANGGOTA')).status).toBe(200);
      const body = { name: `Kat ${ctx.suffix}`, codePrefix: ctx.newPrefix() };
      expect((await api('post', '/categories', 'PETUGAS').send(body)).status).toBe(403);
      expect((await api('post', '/categories', 'ANGGOTA').send(body)).status).toBe(403);

      const created = await api('post', '/categories', 'ADMIN').send(body);
      expect(created.status).toBe(201);
      const id = created.body.data.id as number;

      expect((await api('patch', `/categories/${id}`, 'PETUGAS').send({ name: 'X Y' })).status).toBe(403);
      const patched = await api('patch', `/categories/${id}`, 'ADMIN').send({ name: `Ubah ${ctx.suffix}` });
      expect(patched.status).toBe(200);
      expect(patched.body.data.name).toBe(`Ubah ${ctx.suffix}`);
    });

    it('menolak nama atau prefiks ganda dengan 409 CODE_TAKEN (tidak peka huruf besar-kecil)', async () => {
      const prefix = ctx.newPrefix();
      const first = await api('post', '/categories', 'ADMIN').send({ name: `Dup ${ctx.suffix}`, codePrefix: prefix });
      expect(first.status).toBe(201);

      const samePrefix = await api('post', '/categories', 'ADMIN').send({
        name: `Lain ${ctx.suffix}`,
        codePrefix: prefix.toLowerCase(),
      });
      expect(samePrefix.status).toBe(409);
      expect(samePrefix.body.error.code).toBe('CODE_TAKEN');

      const sameName = await api('post', '/categories', 'ADMIN').send({
        name: `DUP ${ctx.suffix}`,
        codePrefix: ctx.newPrefix(),
      });
      expect(sameName.status).toBe(409);
    });

    it('prefiks tidak boleh diganti bila sudah dipakai barang', async () => {
      const prefix = ctx.newPrefix();
      const cat = await ctx.prisma.category.create({ data: { name: `Pakai ${ctx.suffix}`, codePrefix: prefix } });
      const unit = await ctx.prisma.unit.create({ data: { name: `u${ctx.suffix}`.slice(0, 30) } });
      await ctx.prisma.item.create({
        data: { code: `${prefix}-0001`, name: 'Barang uji', categoryId: cat.id, unitId: unit.id },
      });

      const res = await api('patch', `/categories/${cat.id}`, 'ADMIN').send({ codePrefix: ctx.newPrefix() });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CODE_TAKEN');

      const nameOnly = await api('patch', `/categories/${cat.id}`, 'ADMIN').send({ name: `Nama baru ${ctx.suffix}` });
      expect(nameOnly.status).toBe(200);
    });

    it('prefiks boleh diganti selama belum dipakai, dan 404 untuk id tak dikenal', async () => {
      const cat = await ctx.prisma.category.create({
        data: { name: `Kosong ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
      });
      const next = ctx.newPrefix();
      const res = await api('patch', `/categories/${cat.id}`, 'ADMIN').send({ codePrefix: next });
      expect(res.status).toBe(200);
      expect(res.body.data.codePrefix).toBe(next);
      expect((await api('patch', '/categories/99999999', 'ADMIN').send({ name: 'Tidak ada' })).status).toBe(404);
    });

    it('memvalidasi masukan dengan 422', async () => {
      const res = await api('post', '/categories', 'ADMIN').send({ name: 'A', codePrefix: '!!' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('satuan', () => {
    it('hanya Admin boleh menambah; satuan ganda ditolak', async () => {
      const name = `sat${ctx.suffix}`;
      expect((await api('post', '/units', 'PETUGAS').send({ name })).status).toBe(403);
      const ok = await api('post', '/units', 'ADMIN').send({ name });
      expect(ok.status).toBe(201);
      const dup = await api('post', '/units', 'ADMIN').send({ name: name.toUpperCase() });
      expect(dup.status).toBe(409);
      const list = await api('get', '/units', 'ANGGOTA');
      expect(list.body.data.some((u: { name: string }) => u.name === name)).toBe(true);
    });
  });

  describe('proyek', () => {
    it('Admin dan Petugas boleh menambah, Anggota tidak; hanya Admin boleh mengubah', async () => {
      const name = `Proyek ${ctx.suffix}`;
      expect((await api('post', '/projects', 'ANGGOTA').send({ name })).status).toBe(403);
      const created = await api('post', '/projects', 'PETUGAS').send({ name });
      expect(created.status).toBe(201);
      expect(created.body.data.isActive).toBe(true);
      const id = created.body.data.id as number;

      expect((await api('patch', `/projects/${id}`, 'PETUGAS').send({ isActive: false })).status).toBe(403);
      const off = await api('patch', `/projects/${id}`, 'ADMIN').send({ isActive: false });
      expect(off.status).toBe(200);
      expect(off.body.data.isActive).toBe(false);
    });

    it('menyaring proyek aktif dengan ?active=true', async () => {
      const active = await api('get', '/projects?active=true', 'ANGGOTA');
      expect(active.status).toBe(200);
      expect(active.body.data.every((p: { isActive: boolean }) => p.isActive)).toBe(true);
      expect((await api('get', '/projects?active=semua', 'ANGGOTA')).status).toBe(422);
    });
  });
});
