import type { TrxType } from '@bengkelkit/shared';

export const TRX_TYPE_LABEL: Record<TrxType, string> = {
  OPENING: 'Stok awal',
  IN: 'Masuk',
  OUT: 'Keluar',
  LOAN: 'Pinjam',
  RETURN: 'Kembali',
  MOVE: 'Pindah',
  ADJUST: 'Koreksi',
};
