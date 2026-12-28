import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    // Uji integrasi berbagi satu database uji, jadi berkas uji dijalankan satu per satu.
    fileParallelism: false,
    testTimeout: 15000,
    globalSetup: ['./src/test/globalSetup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.DATABASE_URL ?? 'mysql://user:pass@localhost:3306/placeholder_test',
      JWT_ACCESS_SECRET:
        process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-minimal-32-karakter-panjang',
    },
  },
});
