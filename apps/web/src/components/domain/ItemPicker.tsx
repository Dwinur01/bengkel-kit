import { Search } from 'lucide-react';
import { useState } from 'react';
import type { ItemListEntry } from '@bengkelkit/shared';
import { useItems } from '../../api/items';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatQuantity } from '../../lib/format';
import { Input, StatusBadge } from '../ui';
import { ItemPhoto } from './ItemPhoto';

/** Pemilih barang: cari nama/kode, tampilkan foto, kode, dan stok (DESIGN.md ItemPicker). */
export function ItemPicker({
  onSelect,
  label = 'Tambah barang',
  excludeTools = false,
  onlyInStock = false,
}: {
  onSelect: (item: ItemListEntry) => void;
  label?: string;
  /** Alat pinjaman tidak boleh dicatat lewat barang masuk/keluar. */
  excludeTools?: boolean;
  onlyInStock?: boolean;
}) {
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 250);
  const enabled = q.length > 0;
  const { data, isFetching } = useItems({
    page: 1,
    pageSize: 8,
    q,
    categoryId: '',
    kind: excludeTools ? 'CONSUMABLE' : '',
    locationId: '',
    stockStatus: '',
    isActive: 'true',
    sort: 'name',
  });
  const results = enabled
    ? (data?.data ?? []).filter((i) => !onlyInStock || Number(i.totalStock) > 0)
    : [];

  return (
    <div className="space-y-2">
      <Input
        label={label}
        type="search"
        placeholder="Cari nama atau kode barang…"
        leftAddon={<Search className="h-4 w-4" />}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
      />
      {enabled && (
        <ul
          role="listbox"
          aria-label="Hasil pencarian barang"
          className="max-h-72 divide-y divide-outline overflow-y-auto rounded-lg border border-outline bg-surface"
        >
          {results.length === 0 && (
            <li className="p-3 text-sm text-foreground-muted">
              {isFetching ? 'Mencari…' : 'Tidak ada barang yang cocok.'}
            </li>
          )}
          {results.map((item) => (
            <li key={item.id} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onSelect(item);
                  setText('');
                }}
                className="flex min-h-[56px] w-full items-center gap-3 p-2 text-left hover:bg-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ItemPhoto photoUrl={item.photoUrl} alt="" className="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{item.name}</span>
                  <span className="block font-mono text-xs text-foreground-muted">{item.code}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-mono text-xs tabular-nums text-foreground">
                    {formatQuantity(item.totalStock)} {item.unit.name}
                  </span>
                  <StatusBadge status={item.stockStatus} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
