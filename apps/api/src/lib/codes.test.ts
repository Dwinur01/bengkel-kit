import { describe, expect, it } from 'vitest';
import { MAX_LOCATION_CODE_LENGTH, buildLocationCode, formatItemCode } from './codes.js';

describe('formatItemCode', () => {
  it('membentuk PREFIKS-NNNN dengan nol di depan', () => {
    expect(formatItemCode('ELK', 1)).toBe('ELK-0001');
    expect(formatItemCode('BHP', 14)).toBe('BHP-0014');
    expect(formatItemCode('MEK', 1234)).toBe('MEK-1234');
  });

  it('tetap utuh bila urutan melebihi 4 digit', () => {
    expect(formatItemCode('K3', 12345)).toBe('K3-12345');
  });
});

describe('buildLocationCode', () => {
  it('menyusun jalur dari kode induk dan segmen', () => {
    expect(buildLocationCode(null, 'RAK-A')).toBe('RAK-A');
    expect(buildLocationCode('RAK-A', 'L2')).toBe('RAK-A/L2');
    expect(buildLocationCode('RAK-A/L2', 'K3')).toBe('RAK-A/L2/K3');
  });

  it('menyediakan batas panjang jalur sesuai kolom database (VARCHAR 40)', () => {
    expect(MAX_LOCATION_CODE_LENGTH).toBe(40);
  });
});
