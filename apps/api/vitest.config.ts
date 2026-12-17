import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    testTimeout: 15000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL ?? 'mysql://root:password@localhost:3306/bengkelkit_test',
      JWT_ACCESS_SECRET:
        process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-minimal-32-karakter-panjang',
      JWT_REFRESH_SECRET:
        process.env.JWT_REFRESH_SECRET ?? 'test-refresh-secret-minimal-32-karakter-panjang',
    },
  },
});
