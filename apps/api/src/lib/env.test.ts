import { describe, expect, it } from 'vitest';
import { assertSeedPasswordNotPlaceholder, parseEnv } from './env-schema.js';

describe('Validasi environment & placeholder rahasia', () => {
  const baseEnv = {
    NODE_ENV: 'development',
    DATABASE_URL: 'mysql://user:pass@localhost:3306/bengkelkit',
    JWT_ACCESS_SECRET: 'rahasia-super-panjang-minimal-32-karakter-valid',
  };

  it('menerima konfigurasi valid dan default TRUST_PROXY=false', () => {
    const res = parseEnv(baseEnv);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.TRUST_PROXY).toBe(false);
    }
  });

  it('mem-parse TRUST_PROXY angka hop dan boolean', () => {
    const hopRes = parseEnv({ ...baseEnv, TRUST_PROXY: '1' });
    expect(hopRes.success).toBe(true);
    if (hopRes.success) {
      expect(hopRes.data.TRUST_PROXY).toBe(1);
    }

    const trueRes = parseEnv({ ...baseEnv, TRUST_PROXY: 'true' });
    expect(trueRes.success).toBe(true);
    if (trueRes.success) {
      expect(trueRes.data.TRUST_PROXY).toBe(true);
    }

    const invalidRes = parseEnv({ ...baseEnv, TRUST_PROXY: 'invalid' });
    expect(invalidRes.success).toBe(false);
  });

  it('menolak JWT_ACCESS_SECRET placeholder saat NODE_ENV=production', () => {
    const res1 = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'ganti-dengan-secret-minimal-32-karakter-acak',
    });
    expect(res1.success).toBe(false);

    const res2 = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'my-changeme-secret-minimal-32-karakter-panjang',
    });
    expect(res2.success).toBe(false);

    const resOk = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
    });
    expect(resOk.success).toBe(true);
  });

  it('menolak ADMIN_INITIAL_PASSWORD placeholder saat seed di mode production', () => {
    expect(() =>
      assertSeedPasswordNotPlaceholder('production', 'Admin123!ChangeMe'),
    ).toThrow();
    expect(() =>
      assertSeedPasswordNotPlaceholder('production', 'ganti-dengan-password'),
    ).toThrow();
    expect(() =>
      assertSeedPasswordNotPlaceholder('development', 'Admin123!ChangeMe'),
    ).not.toThrow();
    expect(() =>
      assertSeedPasswordNotPlaceholder('production', 'SandiKuat#2026!'),
    ).not.toThrow();
  });
});
