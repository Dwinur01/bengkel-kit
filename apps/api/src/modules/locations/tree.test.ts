import { describe, expect, it } from 'vitest';
import { buildLocationTree, type LocationRow } from './service.js';

const row = (id: number, code: string, parentId: number | null, isActive = true): LocationRow => ({
  id,
  code,
  name: code.split('/').pop() as string,
  parentId,
  note: null,
  capacity: null,
  isActive,
});

describe('buildLocationTree', () => {
  const rows = [
    row(1, 'RAK-A', null),
    row(2, 'RAK-A/L2', 1),
    row(3, 'RAK-A/L2/K3', 2),
    row(4, 'RAK-C', null),
  ];

  it('menyusun pohon bertingkat dan menempelkan jumlah jenis barang', () => {
    const tree = buildLocationTree(rows, new Map([[3, 5], [4, 2]]));
    expect(tree.map((n) => n.code)).toEqual(['RAK-A', 'RAK-C']);
    expect(tree[0]!.children[0]!.children[0]!.code).toBe('RAK-A/L2/K3');
    expect(tree[0]!.children[0]!.children[0]!.itemCount).toBe(5);
    expect(tree[1]!.itemCount).toBe(2);
    expect(tree[0]!.itemCount).toBe(0);
  });

  it('menganggap lokasi dengan induk tak ditemukan sebagai akar', () => {
    const tree = buildLocationTree([row(9, 'YATIM', 99)], new Map());
    expect(tree).toHaveLength(1);
    expect(tree[0]!.code).toBe('YATIM');
  });

  it('mempertahankan status nonaktif', () => {
    const tree = buildLocationTree([row(1, 'RAK-X', null, false)], new Map());
    expect(tree[0]!.isActive).toBe(false);
  });
});
