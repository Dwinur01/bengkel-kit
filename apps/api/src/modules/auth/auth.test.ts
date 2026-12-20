import argon2 from 'argon2';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const skipDbTests = process.env.SKIP_DB_TESTS === '1';

describe.skipIf(skipDbTests)('Auth & Database Integrity (Integration)', () => {
  let app: ReturnType<typeof import('../../app.js').createApp>;
  let prisma: typeof import('../../lib/prisma.js').prisma;

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL.trim() === '') {
      throw new Error(
        'TEST_DATABASE_URL wajib diisi untuk menjalankan uji integrasi (atau set SKIP_DB_TESTS=1).',
      );
    }

    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-minimal-32-karakter-panjang';

    const appMod = await import('../../app.js');
    const prismaMod = await import('../../lib/prisma.js');
    const { authenticate } = await import('../../middleware/auth.js');
    const { requireRole } = await import('../../middleware/requireRole.js');
    const { errorHandler } = await import('../../middleware/errorHandler.js');

    prisma = prismaMod.prisma;
    app = appMod.createApp();

    // Endpoint uji khusus Admin untuk memverifikasi requireRole
    const testRouter = express.Router();
    testRouter.get('/admin-ping', authenticate, requireRole('ADMIN'), (_req, res) => {
      res.json({ data: { pong: true } });
    });
    app.use('/api/v1/test', testRouter);
    app.use(errorHandler);
  });

  beforeEach(async () => {
    await prisma.auditLog.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.stockLevel.deleteMany();
    await prisma.item.deleteMany({ where: { lines: { none: {} } } });
    await prisma.location.deleteMany({
      where: { parentId: { not: null }, lines: { none: {} }, items: { none: {} } },
    });
    await prisma.location.deleteMany({
      where: { lines: { none: {} }, items: { none: {} } },
    });
    await prisma.category.deleteMany({ where: { items: { none: {} } } });
    await prisma.unit.deleteMany({ where: { items: { none: {} } } });
    await prisma.user.deleteMany({
      where: { createdTrx: { none: {} }, actedTrx: { none: {} } },
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('login berhasil dengan email/username, gagal dengan pesan generik, dan menolak user nonaktif', async () => {
    const hash = await argon2.hash('Rahasia123!');
    await prisma.user.createMany({
      data: [
        {
          name: 'Admin Uji',
          email: 'admin@test.local',
          username: 'adminuji',
          passwordHash: hash,
          role: 'ADMIN',
          isActive: true,
        },
        {
          name: 'User Nonaktif',
          email: 'nonaktif@test.local',
          username: 'nonaktif',
          passwordHash: hash,
          role: 'ANGGOTA',
          isActive: false,
        },
      ],
    });

    // Login dengan email
    const okEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@test.local', password: 'Rahasia123!' });
    expect(okEmail.status).toBe(200);
    expect(okEmail.body.data.accessToken).toBeTypeOf('string');
    expect(okEmail.headers['set-cookie']).toBeDefined();

    // Login dengan username
    const okUser = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'adminuji', password: 'Rahasia123!' });
    expect(okUser.status).toBe(200);

    // Password salah vs user tidak ada harus mengembalikan pesan identik
    const badPass = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@test.local', password: 'Salah!' });
    const badUser = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'tidakada@test.local', password: 'Salah!' });
    expect(badPass.status).toBe(401);
    expect(badUser.status).toBe(401);
    expect(badPass.body.error.message).toBe(badUser.body.error.message);

    // User nonaktif ditolak
    const inactiveRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nonaktif@test.local', password: 'Rahasia123!' });
    expect(inactiveRes.status).toBe(401);
  });

  it('menjalankan verifikasi argon2 untuk user yang tidak ditemukan', async () => {
    const verifySpy = vi.spyOn(argon2, 'verify');
    try {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'tidakpernahada@test.local', password: 'PasswordAcak123!' });

      expect(res.status).toBe(401);
      expect(verifySpy).toHaveBeenCalledTimes(1);
      const result = await verifySpy.mock.results[0]!.value;
      expect(result).toBe(false);
    } finally {
      verifySpy.mockRestore();
    }
  });

  it('rotasi refresh token mencabut token lama dan logout mencabut sesi', async () => {
    const hash = await argon2.hash('Rahasia123!');
    await prisma.user.create({
      data: {
        name: 'Petugas Uji',
        email: 'petugas@test.local',
        passwordHash: hash,
        role: 'PETUGAS',
        isActive: true,
      },
    });

    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ identifier: 'petugas@test.local', password: 'Rahasia123!' });
    expect(loginRes.status).toBe(200);
    const oldCookie = loginRes.headers['set-cookie'];

    // Refresh berhasil dan menghasilkan cookie baru
    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTypeOf('string');

    // Token lama tidak bisa dipakai lagi
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldCookie!);
    expect(replayRes.status).toBe(401);

    // Logout mencabut token aktif
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutRefresh = await agent.post('/api/v1/auth/refresh');
    expect(afterLogoutRefresh.status).toBe(401);
  });

  it('dua permintaan refresh bersamaan dengan token sama hanya meloloskan satu permintaan', async () => {
    const hash = await argon2.hash('Rahasia123!');
    await prisma.user.create({
      data: {
        name: 'Petugas Konkuren',
        email: 'konkuren@test.local',
        passwordHash: hash,
        role: 'PETUGAS',
        isActive: true,
      },
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'konkuren@test.local', password: 'Rahasia123!' });
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers['set-cookie']!;

    const [resA, resB] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').set('Cookie', cookie),
      request(app).post('/api/v1/auth/refresh').set('Cookie', cookie),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);
  });

  it('trigger memblokir UPDATE/DELETE pada Transaction & TransactionLine dan CHECK menolak stok negatif', async () => {
    const suffix = String(Date.now()).slice(-5);
    const hash = await argon2.hash('Rahasia123!');
    const user = await prisma.user.create({
      data: {
        name: 'Admin DB',
        email: `admindb-${suffix}@test.local`,
        passwordHash: hash,
        role: 'ADMIN',
      },
    });
    const cat = await prisma.category.create({
      data: { name: `Elektrikal-${suffix}`, codePrefix: `E${suffix}` },
    });
    const unit = await prisma.unit.create({ data: { name: `pcs-${suffix}` } });
    const loc = await prisma.location.create({
      data: { code: `RAK-${suffix}`, name: `Rak ${suffix}` },
    });
    const item = await prisma.item.create({
      data: {
        code: `E${suffix}-0001`,
        name: 'Kabel Test',
        categoryId: cat.id,
        unitId: unit.id,
      },
    });

    const trx = await prisma.transaction.create({
      data: {
        trxNo: `TRX-TEST-${suffix}-0001`,
        type: 'OPENING',
        occurredAt: new Date(),
        createdById: user.id,
        lines: {
          create: {
            itemId: item.id,
            locationId: loc.id,
            delta: 10,
            balanceAfter: 10,
          },
        },
      },
      include: { lines: true },
    });

    const lineId = trx.lines[0]!.id;

    await expect(
      prisma.transaction.update({ where: { id: trx.id }, data: { note: 'ubah' } }),
    ).rejects.toThrow();
    await expect(prisma.transaction.delete({ where: { id: trx.id } })).rejects.toThrow();

    await expect(
      prisma.transactionLine.update({ where: { id: lineId }, data: { note: 'ubah' } }),
    ).rejects.toThrow();
    await expect(prisma.transactionLine.delete({ where: { id: lineId } })).rejects.toThrow();

    // Uji CHECK (quantity >= 0) pada StockLevel
    await expect(
      prisma.stockLevel.create({
        data: {
          itemId: item.id,
          locationId: loc.id,
          quantity: -1,
        },
      }),
    ).rejects.toThrow();
  });
});
