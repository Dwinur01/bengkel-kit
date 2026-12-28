import { describe, expect, it } from 'vitest';
import { computeStockStatus, formatQuantity, sumQuantities } from './decimal.js';

describe('computeStockStatus (ITEM-07)', () => {
  it('Habis bila total 0', () => {
    expect(computeStockStatus('0', '10')).toBe('HABIS');
    expect(computeStockStatus(0, 0)).toBe('HABIS');
  });

  it('Menipis bila total ≤ minimum dan > 0', () => {
    expect(computeStockStatus('10', '10')).toBe('MENIPIS');
    expect(computeStockStatus('9.999', '10')).toBe('MENIPIS');
  });

  it('Aman bila total > minimum', () => {
    expect(computeStockStatus('10.001', '10')).toBe('AMAN');
    expect(computeStockStatus('1', '0')).toBe('AMAN');
  });
});

describe('desimal', () => {
  it('menjumlah tanpa galat pembulatan floating point', () => {
    expect(formatQuantity(sumQuantities(['0.1', '0.2']))).toBe('0.300');
  });

  it('memformat 3 desimal tetap', () => {
    expect(formatQuantity('50')).toBe('50.000');
    expect(formatQuantity(1.5)).toBe('1.500');
  });
});
