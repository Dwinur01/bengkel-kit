import { useCallback, useEffect, useRef, useState } from 'react';
import type { ItemListEntry } from '@bengkelkit/shared';
import { useItem } from '../api/items';

export interface StockLine {
  key: string;
  item: ItemListEntry;
  locationId: string;
  toLocationId: string;
  quantity: string;
  note: string;
}

let lineCounter = 0;

/**
 * Mengelola baris barang pada form transaksi. `problems` dilaporkan tiap baris (stok kurang,
 * lokasi belum dipilih, dst.) sehingga halaman bisa menonaktifkan tombol simpan.
 */
export function useStockLines(prefillItemId: number | null, options: { excludeTools: boolean }) {
  const [lines, setLines] = useState<StockLine[]>([]);
  const [problems, setProblems] = useState<Record<string, string | null>>({});
  const [prefillNotice, setPrefillNotice] = useState<string | null>(null);
  const prefill = useItem(prefillItemId);
  const prefilled = useRef(false);

  const add = useCallback((item: ItemListEntry, defaults: Partial<StockLine> = {}) => {
    lineCounter += 1;
    setLines((prev) => [
      ...prev,
      {
        key: `line-${lineCounter}`,
        item,
        locationId: defaults.locationId ?? '',
        toLocationId: '',
        quantity: defaults.quantity ?? '1',
        note: '',
      },
    ]);
  }, []);

  useEffect(() => {
    if (!prefill.data || prefilled.current) return;
    prefilled.current = true;
    if (options.excludeTools && prefill.data.kind === 'TOOL') {
      setPrefillNotice(`${prefill.data.name} adalah alat pinjaman, tidak bisa dicatat di sini.`);
      return;
    }
    if (!prefill.data.isActive) {
      setPrefillNotice(`${prefill.data.name} sudah nonaktif.`);
      return;
    }
    add(prefill.data);
  }, [prefill.data, options.excludeTools, add]);

  const update = useCallback((key: string, patch: Partial<StockLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }, []);

  const remove = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
    setProblems((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setLines([]);
    setProblems({});
  }, []);

  const reportProblem = useCallback((key: string, message: string | null) => {
    setProblems((prev) => (prev[key] === message ? prev : { ...prev, [key]: message }));
  }, []);

  const hasProblem = lines.length === 0 || lines.some((l) => problems[l.key] !== null && problems[l.key] !== undefined);

  return { lines, add, update, remove, reset, reportProblem, hasProblem, prefillNotice };
}
