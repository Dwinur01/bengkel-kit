import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootstrapApi, type ApiContext } from '../../test/fixtures.js';

const skip = process.env.SKIP_DB_TESTS === '1';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe.skipIf(skip)('Lokasi (integrasi)', () => {
  let ctx: ApiContext;
  let rootCode: string;
  const api = (method: 'get' | 'post' | 'patch', url: string, role: 'ADMIN' | 'PETUGAS' | 'ANGGOTA') =>
    request(ctx.app)[method](`/api/v1${url}`).set('Authorization', ctx.bearer(role));

  async function createLocation(
    body: Record<string, unknown>,
    role: 'ADMIN' | 'PETUGAS' | 'ANGGOTA' = 'PETUGAS',
  ) {
    return api('post', '/locations', role).send(body);
  }

  beforeAll(async () => {
    ctx = await bootstrapApi();
    rootCode = `LK${ctx.suffix}`.toUpperCase();
  });
  afterAll(async () => {
    await ctx?.close();
  });

  it('menolak tanpa token, dan Anggota tidak boleh menulis', async () => {
    expect((await request(ctx.app).get('/api/v1/locations')).status).toBe(401);
    expect((await api('get', '/locations', 'ANGGOTA')).status).toBe(200);
    expect((await createLocation({ name: 'Rak', code: 'XX' }, 'ANGGOTA')).status).toBe(403);
  });

  it('menyusun kode jalur penuh dari kode induk + segmen (LOC-02)', async () => {
    const root = await createLocation({ name: 'Rak uji', code: rootCode });
    expect(root.status).toBe(201);
    expect(root.body.data.code).toBe(rootCode);

    const level2 = await createLocation({ name: 'Lantai 2', code: 'l2', parentId: root.body.data.id });
    expect(level2.status).toBe(201);
    expect(level2.body.data.code).toBe(`${rootCode}/L2`);

    const level3 = await createLocation({ name: 'Kotak 3', code: 'K3', parentId: level2.body.data.id });
    expect(level3.body.data.code).toBe(`${rootCode}/L2/K3`);
    expect(level3.body.data.parent.code).toBe(`${rootCode}/L2`);
  });

  it('menolak kode ganda, termasuk yang hanya beda huruf besar-kecil (BR-05)', async () => {
    const dup = await createLocation({ name: 'Ganda', code: rootCode.toLowerCase() });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CODE_TAKEN');

    // Pengaman di tingkat database, bukan hanya pemeriksaan aplikasi.
    await expect(
      ctx.prisma.location.create({ data: { code: rootCode.toLowerCase(), name: 'Langsung' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('memvalidasi induk dan panjang jalur', async () => {
    expect((await createLocation({ name: 'Yatim', code: 'Y1', parentId: 99999999 })).status).toBe(422);
    expect((await createLocation({ name: 'Garis', code: 'A/B' })).status).toBe(422);

    const longRoot = await createLocation({ name: 'Panjang', code: `P${ctx.suffix}`.toUpperCase().padEnd(20, 'X') });
    expect(longRoot.status).toBe(201);
    const l2 = await createLocation({ name: 'Anak', code: 'ANAKANAKANAKANAK1', parentId: longRoot.body.data.id });
    expect(l2.status).toBe(201);
    const tooLong = await createLocation({ name: 'Terlalu', code: 'TERLALUPANJANG1', parentId: l2.body.data.id });
    expect(tooLong.status).toBe(422);
  });

  it('PATCH hanya mengubah nama/catatan/kapasitas; kode dan induk ditolak', async () => {
    const created = await createLocation({ name: 'Awal', code: `E${ctx.suffix}`.toUpperCase() });
    const id = created.body.data.id as number;

    expect((await api('patch', `/locations/${id}`, 'PETUGAS').send({ code: 'BARU' })).status).toBe(422);
    expect((await api('patch', `/locations/${id}`, 'PETUGAS').send({ parentId: 1 })).status).toBe(422);
    expect((await api('patch', `/locations/${id}`, 'ANGGOTA').send({ name: 'X' })).status).toBe(403);

    const ok = await api('patch', `/locations/${id}`, 'PETUGAS').send({ name: 'Diubah', note: 'Catatan', capacity: 12 });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ name: 'Diubah', note: 'Catatan', capacity: 12 });
    expect(ok.body.data.code).toBe(`E${ctx.suffix}`.toUpperCase());
  });

  it('GET /locations mengembalikan pohon; ?flat=true mengembalikan daftar datar', async () => {
    const tree = await api('get', '/locations', 'ANGGOTA');
    expect(tree.status).toBe(200);
    const root = tree.body.data.find((n: { code: string }) => n.code === rootCode);
    expect(root.children[0].code).toBe(`${rootCode}/L2`);
    expect(root.children[0].children[0].code).toBe(`${rootCode}/L2/K3`);

    const flat = await api('get', '/locations?flat=true', 'ANGGOTA');
    const flatRoot = flat.body.data.find((n: { code: string }) => n.code === rootCode);
    expect(flatRoot.children).toEqual([]);
    expect(flat.body.data.some((n: { code: string }) => n.code === `${rootCode}/L2/K3`)).toBe(true);
  });

  describe('nonaktifkan (LOC-04)', () => {
    it('ditolak bila masih ada sub-lokasi aktif', async () => {
      const root = await ctx.prisma.location.findFirstOrThrow({ where: { code: rootCode } });
      const res = await api('post', `/locations/${root.id}/deactivate`, 'ADMIN');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('LOCATION_NOT_EMPTY');
    });

    it('ditolak bila masih berisi stok, dan isinya tampil di detail (LOC-06)', async () => {
      const cat = await ctx.prisma.category.create({
        data: { name: `KatLok ${ctx.suffix}`, codePrefix: ctx.newPrefix() },
      });
      const unit = await ctx.prisma.unit.create({ data: { name: `ul${ctx.suffix}` } });
      const leaf = await ctx.prisma.location.findFirstOrThrow({ where: { code: `${rootCode}/L2/K3` } });

      const item = await api('post', '/items', 'PETUGAS').send({
        name: `Isi lokasi ${ctx.suffix}`,
        categoryId: cat.id,
        unitId: unit.id,
        defaultLocationId: leaf.id,
        initialStock: 7,
      });
      expect(item.status).toBe(201);

      const detail = await api('get', `/locations/${leaf.id}`, 'ANGGOTA');
      expect(detail.body.data.contents).toHaveLength(1);
      expect(detail.body.data.contents[0]).toMatchObject({ itemName: `Isi lokasi ${ctx.suffix}`, quantity: '7.000' });
      expect(detail.body.data.itemCount).toBe(1);

      const res = await api('post', `/locations/${leaf.id}/deactivate`, 'ADMIN');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('LOCATION_NOT_EMPTY');
    });

    it('hanya Admin boleh menonaktifkan; lokasi kosong berhasil dinonaktifkan', async () => {
      const created = await createLocation({ name: 'Kosong', code: `Z${ctx.suffix}`.toUpperCase() });
      const id = created.body.data.id as number;
      expect((await api('post', `/locations/${id}/deactivate`, 'PETUGAS')).status).toBe(403);
      const res = await api('post', `/locations/${id}/deactivate`, 'ADMIN');
      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(false);
    });

    it('lokasi nonaktif tidak bisa dijadikan induk baru, dan id tak dikenal → 404', async () => {
      const off = await ctx.prisma.location.findFirstOrThrow({
        where: { code: `Z${ctx.suffix}`.toUpperCase() },
      });
      expect((await createLocation({ name: 'Anak', code: 'A1', parentId: off.id })).status).toBe(422);
      expect((await api('post', '/locations/99999999/deactivate', 'ADMIN')).status).toBe(404);
      expect((await api('get', '/locations/99999999', 'ANGGOTA')).status).toBe(404);
    });
  });

  describe('QR lokasi (LOC-07)', () => {
    it('Admin/Petugas mendapat PNG; Anggota ditolak', async () => {
      const loc = await ctx.prisma.location.findFirstOrThrow({ where: { code: `${rootCode}/L2/K3` } });
      const png = await api('get', `/locations/${loc.id}/qr`, 'PETUGAS');
      expect(png.status).toBe(200);
      expect(png.headers['content-type']).toContain('image/png');
      expect((png.body as Buffer).subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);

      const dl = await api('get', `/locations/${loc.id}/qr?download=1`, 'ADMIN');
      expect(dl.headers['content-disposition']).toContain('attachment');
      expect(dl.headers['content-disposition']).toContain(`QR-${rootCode}_L2_K3.png`);

      expect((await api('get', `/locations/${loc.id}/qr`, 'ANGGOTA')).status).toBe(403);
    });
  });
});
