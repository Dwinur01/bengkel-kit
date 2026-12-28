import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';

export type TestRole = 'ADMIN' | 'PETUGAS' | 'ANGGOTA';

/**
 * Menyiapkan aplikasi untuk uji integrasi: memakai TEST_DATABASE_URL, folder unggahan
 * sementara, dan tiga pengguna uji (token dibuat langsung agar tidak bergantung pada login).
 * Data uji memakai akhiran acak sehingga tidak perlu dihapus (transaksi memang tidak bisa dihapus).
 */
export async function bootstrapApi() {
  if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL.trim() === '') {
    throw new Error(
      'TEST_DATABASE_URL wajib diisi untuk menjalankan uji integrasi (atau set SKIP_DB_TESTS=1).',
    );
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-minimal-32-karakter-panjang';
  const uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bk-it-uploads-'));
  process.env.UPLOAD_DIR = uploadDir;

  const { createApp } = await import('../app.js');
  const { prisma } = await import('../lib/prisma.js');
  const app = createApp();

  const suffix = randomBytes(4).toString('hex');
  const tokens = {} as Record<TestRole, string>;
  const userIds = {} as Record<TestRole, number>;
  for (const role of ['ADMIN', 'PETUGAS', 'ANGGOTA'] as const) {
    const key = role.toLowerCase();
    const user = await prisma.user.create({
      data: {
        name: `Uji ${role}`,
        email: `uji-${key}-${suffix}@test.local`,
        username: `uji_${key}_${suffix}`,
        passwordHash: 'tidak-dipakai',
        role,
      },
    });
    userIds[role] = user.id;
    tokens[role] = jwt.sign({ sub: String(user.id), role }, process.env.JWT_ACCESS_SECRET, {
      expiresIn: '15m',
    });
  }

  return {
    app,
    prisma,
    uploadDir,
    suffix,
    userIds,
    bearer: (role: TestRole) => `Bearer ${tokens[role]}`,
    /** Prefiks kategori unik (maks. 6 karakter), mis. `T3FA9`. */
    newPrefix: () => `T${randomBytes(2).toString('hex').toUpperCase()}`,
    async close() {
      await prisma.$disconnect();
      await fs.rm(uploadDir, { recursive: true, force: true });
    },
  };
}

export type ApiContext = Awaited<ReturnType<typeof bootstrapApi>>;

export function makePng(width = 300, height = 200): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#ea580c' } })
    .png()
    .toBuffer();
}
