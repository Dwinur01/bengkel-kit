import { execSync } from 'node:child_process';
import argon2 from 'argon2';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const hasTestDb = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!hasTestDb)('Auth & Database Integrity (Integration)', () => {
  let app: ReturnType<typeof import('../../app.js').createApp>;
  let prisma: typeof import('../../lib/prisma.js').prisma;

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!;
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-minimal-32-karakter-panjang';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET ?? 'test-refresh-secret-minimal-32-karakter-panjang';

    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL! },
      stdio: 'pipe',
    });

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
    await prisma.item.deleteMany();
    await prisma.location.deleteMany();
    await prisma.category.deleteMany();
    await prisma.unit.deleteMany();
    await prisma.user.deleteMany();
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

  it('trigger memblokir UPDATE/DELETE pada Transaction & TransactionLine dan CHECK menolak stok negatif', async () => {
    const hash = await argon2.hash('Rahasia123!');
    const user = await prisma.user.create({
      data: {
        name: 'Admin DB',
        email: 'admindb@test.local',
        passwordHash: hash,
        role: 'ADMIN',
      },
    });
    const cat = await prisma.category.create({ data: { name: 'Elektrikal', codePrefix: 'ELK' } });
    const unit = await prisma.unit.create({ data: { name: 'pcs' } });
    const loc = await prisma.location.create({ data: { code: 'RAK-A', name: 'Rak A' } });
    const item = await prisma.item.create({
      data: {
        code: 'ELK-0001',
        name: 'Kabel Test',
        categoryId: cat.id,
        unitId: unit.id,
      },
    });

    const trx = await prisma.transaction.create({
      data: {
        trxNo: 'TRX-20261217-0001',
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
