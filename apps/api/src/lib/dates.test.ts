import { describe, expect, it } from 'vitest';
import { formatWib, parseRangeEndExclusive, parseRangeStart } from './dates.js';

describe('rentang tanggal WIB', () => {
  it('tanggal polos dibaca sebagai awal hari WIB', () => {
    expect(parseRangeStart('2026-12-15').toISOString()).toBe('2026-12-14T17:00:00.000Z');
  });

  it('batas akhir tanggal polos mencakup seluruh hari itu', () => {
    expect(parseRangeEndExclusive('2026-12-15').toISOString()).toBe('2026-12-15T17:00:00.000Z');
  });

  it('nilai ber-offset dipakai apa adanya dan batas akhirnya inklusif', () => {
    expect(parseRangeStart('2026-12-15T10:00:00Z').toISOString()).toBe('2026-12-15T10:00:00.000Z');
    const end = parseRangeEndExclusive('2026-12-15T10:00:00Z');
    expect(end.getTime()).toBe(new Date('2026-12-15T10:00:00Z').getTime() + 1);
  });
});

describe('formatWib', () => {
  it('memformat waktu dalam WIB', () => {
    expect(formatWib(new Date('2026-12-15T17:30:00Z'))).toBe('2026-12-16 00:30');
    expect(formatWib(new Date('2026-12-15T05:05:00Z'))).toBe('2026-12-15 12:05');
  });
});
