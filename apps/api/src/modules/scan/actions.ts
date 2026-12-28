import type { ScanAction } from '@bengkelkit/shared';

export type ScanRole = 'ADMIN' | 'PETUGAS' | 'ANGGOTA';

/** Kode hasil scan: `ITM:<kode>`, `LOC:<kode>`, atau kode polos dari input manual. */
export function parseScanCode(raw: string): { kind: 'ITEM' | 'LOCATION' | 'ANY'; value: string } {
  const text = raw.trim();
  const match = /^(ITM|LOC):(.+)$/i.exec(text);
  if (match) {
    return { kind: match[1]!.toUpperCase() === 'ITM' ? 'ITEM' : 'LOCATION', value: match[2]!.trim() };
  }
  return { kind: 'ANY', value: text };
}

/**
 * Aksi yang ditawarkan pada kartu hasil scan (API.md bagian 9). Aksi peminjaman (LOAN/RETURN)
 * menyusul di Fase 3, sehingga alat hanya mendapat Detail dan Pindah.
 */
export function computeScanActions(input: {
  kind: 'CONSUMABLE' | 'TOOL';
  isActive: boolean;
  totalStock: string;
  role: ScanRole;
}): ScanAction[] {
  const actions: ScanAction[] = ['DETAIL'];
  if (!input.isActive) return actions;
  const inStock = Number(input.totalStock) > 0;
  const canWrite = input.role === 'ADMIN' || input.role === 'PETUGAS';

  if (input.kind === 'CONSUMABLE') {
    if (inStock) actions.unshift('OUT');
    if (canWrite) actions.push('IN');
  }
  if (canWrite && inStock) actions.push('MOVE');
  return actions;
}
