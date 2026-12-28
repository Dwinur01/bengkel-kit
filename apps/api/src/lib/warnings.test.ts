import { describe, expect, it } from 'vitest';
import { evaluateStock, type StockChange } from './warnings.js';

const base: StockChange = {
  itemId: 1,
  code: 'MEK-0001',
  name: 'Baut M8×30',
  unit: 'pcs',
  minStock: '100.000',
  before: '300.000',
  after: '240.000',
};

describe('evaluateStock (OUT-05)', () => {
  it('tidak menghasilkan apa pun bila stok masih di atas minimum', () => {
    expect(evaluateStock([base])).toEqual({ warnings: [], notices: [] });
  });

  it('memberi peringatan dan notifikasi saat stok baru turun ke batas minimum', () => {
    const { warnings, notices } = evaluateStock([{ ...base, before: '150.000', after: '100.000' }]);
    expect(warnings).toEqual([
      expect.objectContaining({ code: 'BELOW_MIN_STOCK', itemId: 1 }),
    ]);
    expect(warnings[0]!.message).toContain('100');
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ type: 'STOK_MENIPIS', link: '/barang/1' });
  });

  it('tetap memberi peringatan tetapi tidak menumpuk notifikasi bila sudah di bawah minimum sebelumnya', () => {
    const { warnings, notices } = evaluateStock([{ ...base, before: '80.000', after: '60.000' }]);
    expect(warnings).toHaveLength(1);
    expect(notices).toHaveLength(0);
  });

  it('stok habis → OUT_OF_STOCK dan notifikasi STOK_HABIS', () => {
    const { warnings, notices } = evaluateStock([{ ...base, before: '20.000', after: '0.000' }]);
    expect(warnings[0]).toMatchObject({ code: 'OUT_OF_STOCK' });
    expect(notices[0]).toMatchObject({ type: 'STOK_HABIS' });
  });

  it('stok tetap 0 (sudah habis sebelumnya) tidak membuat notifikasi ulang', () => {
    const { notices } = evaluateStock([{ ...base, before: '0.000', after: '0.000' }]);
    expect(notices).toHaveLength(0);
  });

  it('barang dengan minimum 0 hanya memberi peringatan saat habis', () => {
    const none = evaluateStock([{ ...base, minStock: '0.000', before: '5.000', after: '1.000' }]);
    expect(none.warnings).toHaveLength(0);
    const out = evaluateStock([{ ...base, minStock: '0.000', before: '1.000', after: '0.000' }]);
    expect(out.warnings[0]).toMatchObject({ code: 'OUT_OF_STOCK' });
  });
});
