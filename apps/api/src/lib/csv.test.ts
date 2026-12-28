import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv.js';

describe('csvCell', () => {
  it('membiarkan teks biasa dan mengosongkan null/undefined', () => {
    expect(csvCell('Baut M8')).toBe('Baut M8');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(12.5)).toBe('12.5');
  });

  it('mengutip sel berisi koma, tanda kutip, atau baris baru', () => {
    expect(csvCell('Kabel, NYA')).toBe('"Kabel, NYA"');
    expect(csvCell('Ukuran 1" pipa')).toBe('"Ukuran 1"" pipa"');
    expect(csvCell('baris1\nbaris2')).toBe('"baris1\nbaris2"');
  });

  it('menetralkan rumus spreadsheet (CSV injection)', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+62812')).toBe("'+62812");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
});

describe('toCsv', () => {
  it('diawali BOM UTF-8, berpemisah CRLF, dan diakhiri baris baru', () => {
    const out = toCsv([['a', 'b'], ['1', 'Kabel, NYA']]);
    expect(out.startsWith('\uFEFF')).toBe(true);
    expect(out).toBe('\uFEFFa,b\r\n1,"Kabel, NYA"\r\n');
  });
});
