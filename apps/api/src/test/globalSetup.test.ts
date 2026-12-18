import { describe, expect, it } from 'vitest';
import { validateTestDatabaseUrl } from './globalSetup.js';

describe('validateTestDatabaseUrl', () => {
  const mainDb = 'mysql://user:pass@localhost:3306/bengkelkit';

  it('menolak jika TEST_DATABASE_URL kosong', () => {
    expect(() => validateTestDatabaseUrl(undefined, mainDb)).toThrow(/TEST_DATABASE_URL/);
    expect(() => validateTestDatabaseUrl('', mainDb)).toThrow(/TEST_DATABASE_URL/);
  });

  it('menolak jika TEST_DATABASE_URL sama dengan DATABASE_URL', () => {
    const sameDb = 'mysql://user:pass@localhost:3306/bengkelkit_test';
    expect(() => validateTestDatabaseUrl(sameDb, sameDb)).toThrow(/tidak boleh sama/);
  });

  it('menolak jika nama database tidak berakhiran _test', () => {
    expect(() =>
      validateTestDatabaseUrl('mysql://user:pass@localhost:3306/bengkelkit_dev', mainDb),
    ).toThrow(/_test/);
  });

  it('menerima TEST_DATABASE_URL yang valid dan berakhiran _test', () => {
    const testDb = 'mysql://user:pass@localhost:3306/bengkelkit_test';
    expect(validateTestDatabaseUrl(testDb, mainDb)).toBe(testDb);
  });
});
