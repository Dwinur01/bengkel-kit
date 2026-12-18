import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '../..');

export function validateTestDatabaseUrl(
  testDbUrl: string | undefined,
  mainDbUrl: string | undefined,
): string {
  if (!testDbUrl || testDbUrl.trim() === '') {
    throw new Error(
      'TEST_DATABASE_URL wajib diisi di apps/api/.env atau environment (atau set SKIP_DB_TESTS=1 untuk melewati uji DB secara eksplisit).',
    );
  }

  if (mainDbUrl && testDbUrl === mainDbUrl) {
    throw new Error(
      'Pengaman aktif: TEST_DATABASE_URL tidak boleh sama dengan DATABASE_URL.',
    );
  }

  let dbName = '';
  try {
    const parsed = new URL(testDbUrl);
    dbName = parsed.pathname.replace(/^\//, '');
  } catch {
    throw new Error('TEST_DATABASE_URL bukan URL koneksi database yang valid.');
  }

  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Pengaman aktif: nama database pada TEST_DATABASE_URL ("${dbName}") harus berakhiran "_test".`,
    );
  }

  return testDbUrl;
}

export default async function globalSetup() {
  if (process.env.SKIP_DB_TESTS === '1') {
    console.warn('⚠️  SKIP_DB_TESTS=1: reset dan uji database integrasi dilewati.');
    return;
  }

  const testDbUrl = validateTestDatabaseUrl(
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL,
  );

  execSync('npx prisma migrate reset --force --skip-seed', {
    cwd: apiRoot,
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}
