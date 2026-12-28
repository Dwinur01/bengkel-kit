import { describe, expect, it } from 'vitest';
import { computeScanActions, parseScanCode } from './actions.js';

describe('parseScanCode (SCAN-05)', () => {
  it('mengenali awalan ITM: dan LOC: tanpa peka huruf besar-kecil', () => {
    expect(parseScanCode('ITM:ELK-0012')).toEqual({ kind: 'ITEM', value: 'ELK-0012' });
    expect(parseScanCode('itm:elk-0012')).toEqual({ kind: 'ITEM', value: 'elk-0012' });
    expect(parseScanCode(' LOC:RAK-A/L2/K3 ')).toEqual({ kind: 'LOCATION', value: 'RAK-A/L2/K3' });
  });

  it('kode polos (input manual) dicoba sebagai barang lalu lokasi', () => {
    expect(parseScanCode('ELK-0012')).toEqual({ kind: 'ANY', value: 'ELK-0012' });
  });
});

describe('computeScanActions', () => {
  const consumable = { kind: 'CONSUMABLE' as const, isActive: true, totalStock: '10.000' };

  it('Petugas/Admin: Keluar, Detail, Masuk, Pindah untuk bahan bersetok', () => {
    expect(computeScanActions({ ...consumable, role: 'PETUGAS' })).toEqual(['OUT', 'DETAIL', 'IN', 'MOVE']);
    expect(computeScanActions({ ...consumable, role: 'ADMIN' })).toEqual(['OUT', 'DETAIL', 'IN', 'MOVE']);
  });

  it('Anggota hanya boleh Keluar dan Detail', () => {
    expect(computeScanActions({ ...consumable, role: 'ANGGOTA' })).toEqual(['OUT', 'DETAIL']);
  });

  it('stok kosong menyembunyikan Keluar dan Pindah, tetapi Masuk tetap ada untuk Petugas', () => {
    expect(computeScanActions({ ...consumable, totalStock: '0.000', role: 'PETUGAS' })).toEqual(['DETAIL', 'IN']);
    expect(computeScanActions({ ...consumable, totalStock: '0.000', role: 'ANGGOTA' })).toEqual(['DETAIL']);
  });

  it('alat tidak boleh Keluar/Masuk (alur pinjam menyusul di Fase 3)', () => {
    expect(computeScanActions({ kind: 'TOOL', isActive: true, totalStock: '1.000', role: 'PETUGAS' })).toEqual([
      'DETAIL',
      'MOVE',
    ]);
    expect(computeScanActions({ kind: 'TOOL', isActive: true, totalStock: '1.000', role: 'ANGGOTA' })).toEqual([
      'DETAIL',
    ]);
  });

  it('barang nonaktif hanya Detail', () => {
    expect(computeScanActions({ ...consumable, isActive: false, role: 'ADMIN' })).toEqual(['DETAIL']);
  });
});
