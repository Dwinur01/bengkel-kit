import type { StockWarning } from '@bengkelkit/shared';
import { formatQuantity, toDecimal } from './decimal.js';

export interface StockChange {
  itemId: number;
  code: string;
  name: string;
  unit: string;
  minStock: string;
  /** Total stok barang sebelum dan sesudah transaksi. */
  before: string;
  after: string;
}

export interface LowStockNotice {
  type: 'STOK_MENIPIS' | 'STOK_HABIS';
  itemId: number;
  title: string;
  body: string;
  link: string;
}

/**
 * OUT-05: peringatan ditampilkan setiap kali stok ≤ minimum setelah transaksi. Notifikasi hanya
 * dibuat saat stok *baru saja* turun melewati batas (atau habis), agar tidak membanjiri Admin/Petugas.
 */
export function evaluateStock(changes: StockChange[]): {
  warnings: StockWarning[];
  notices: LowStockNotice[];
} {
  const warnings: StockWarning[] = [];
  const notices: LowStockNotice[] = [];

  for (const c of changes) {
    const after = toDecimal(c.after);
    const before = toDecimal(c.before);
    const min = toDecimal(c.minStock);
    const empty = after.lte(0);
    if (!empty && after.gt(min)) continue;

    const minText = formatQuantity(min).replace(/\.?0+$/, '');
    const afterText = formatQuantity(after).replace(/\.?0+$/, '');
    warnings.push(
      empty
        ? { code: 'OUT_OF_STOCK', itemId: c.itemId, message: `Stok ${c.name} habis.` }
        : {
            code: 'BELOW_MIN_STOCK',
            itemId: c.itemId,
            message: `Stok ${c.name} tersisa ${afterText} ${c.unit}, di bawah atau sama dengan minimum (${minText}).`,
          },
    );

    const crossed = empty ? before.gt(0) : before.gt(min);
    if (crossed) {
      notices.push({
        type: empty ? 'STOK_HABIS' : 'STOK_MENIPIS',
        itemId: c.itemId,
        title: empty ? `Stok ${c.name} habis` : `Stok ${c.name} menipis`,
        body: empty
          ? `${c.name} (${c.code}) kini kosong.`
          : `${c.name} (${c.code}) tersisa ${afterText} ${c.unit}, minimum ${minText}.`,
        link: `/barang/${c.itemId}`,
      });
    }
  }
  return { warnings, notices };
}
