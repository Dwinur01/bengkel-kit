import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';
import { assertSeedPasswordNotPlaceholder } from '../src/lib/env-schema.js';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error('ADMIN_EMAIL dan ADMIN_INITIAL_PASSWORD wajib diatur di environment.');
  }

  assertSeedPasswordNotPlaceholder(process.env.NODE_ENV, adminPassword);

  const adminHash = await argon2.hash(adminPassword);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: 'Administrator',
      email: adminEmail,
      username: 'admin',
      passwordHash: adminHash,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  // Kategori awal (DATABASE.md bagian 6)
  const categories = [
    { name: 'Elektrikal', codePrefix: 'ELK' },
    { name: 'Mekanik', codePrefix: 'MEK' },
    { name: 'Alat Tangan', codePrefix: 'ALT' },
    { name: 'Bahan Habis Pakai', codePrefix: 'BHP' },
    { name: 'Keselamatan', codePrefix: 'K3' },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { codePrefix: cat.codePrefix },
      update: { name: cat.name },
      create: cat,
    });
  }

  // Satuan awal (DATABASE.md bagian 6)
  const units = ['pcs', 'set', 'lembar', 'meter', 'kg', 'liter', 'kotak'];
  for (const name of units) {
    await prisma.unit.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // Lokasi contoh bertingkat (DATABASE.md bagian 6)
  const rakA = await prisma.location.upsert({
    where: { code: 'RAK-A' },
    update: {},
    create: { code: 'RAK-A', name: 'Rak A' },
  });

  const rakAL2 = await prisma.location.upsert({
    where: { code: 'RAK-A/L2' },
    update: {},
    create: { code: 'RAK-A/L2', name: 'Lantai 2', parentId: rakA.id },
  });

  await prisma.location.upsert({
    where: { code: 'RAK-A/L2/K3' },
    update: {},
    create: { code: 'RAK-A/L2/K3', name: 'Kotak 3', parentId: rakAL2.id },
  });

  await prisma.location.upsert({
    where: { code: 'RAK-C' },
    update: {},
    create: { code: 'RAK-C', name: 'Rak C' },
  });

  // Hanya di mode development: akun demo Petugas & Anggota
  if (process.env.NODE_ENV === 'development') {
    const demoPassword = 'Demo123!ChangeMe';
    const demoHash = await argon2.hash(demoPassword);

    await prisma.user.upsert({
      where: { email: 'petugas@bengkelkit.local' },
      update: {},
      create: {
        name: 'Budi Petugas',
        email: 'petugas@bengkelkit.local',
        username: 'petugas',
        passwordHash: demoHash,
        role: Role.PETUGAS,
        isActive: true,
      },
    });

    await prisma.user.upsert({
      where: { email: 'anggota@bengkelkit.local' },
      update: {},
      create: {
        name: 'Siti Anggota',
        email: 'anggota@bengkelkit.local',
        username: 'anggota',
        passwordHash: demoHash,
        role: Role.ANGGOTA,
        isActive: true,
      },
    });
  }

  console.log('Seed BengkelKit selesai.');
}

main()
  .catch((err) => {
    console.error('Seed gagal:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
