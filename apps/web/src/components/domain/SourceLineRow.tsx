import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useItem } from '../../api/items';
import { useLocationList } from '../../api/locations';
import type { StockLine } from '../../hooks/useStockLines';
import { formatQuantity } from '../../lib/format';
import { Button, Input, Select } from '../ui';
import { ItemPhoto } from './ItemPhoto';

/**
 * Baris untuk barang keluar dan pindah lokasi: memilih lokasi asal yang masih punya stok,
 * dan menolak jumlah melebihi stok dengan pesan "Stok hanya tersisa N satuan" (OUT-03).
 */
export function SourceLineRow({
  line,
  mode,
  onChange,
  onRemove,
  onProblem,
}: {
  line: StockLine;
  mode: 'OUT' | 'MOVE';
  onChange: (patch: Partial<StockLine>) => void;
  onRemove: () => void;
  onProblem: (key: string, message: string | null) => void;
}) {
  const { data: detail } = useItem(line.item.id);
  const { data: locations } = useLocationList();
  const [touched, setTouched] = useState(false);

  const stocks = detail?.stocks ?? [];
  const unit = line.item.unit.name;
  const selected = stocks.find((s) => String(s.locationId) === line.locationId);
  const available = selected ? Number(selected.quantity) : 0;
  const qty = Number(line.quantity);

  let problem: string | null = null;
  if (!detail) problem = 'Memuat stok…';
  else if (stocks.length === 0) problem = `${line.item.name} tidak memiliki stok di lokasi mana pun.`;
  else if (!line.locationId) problem = 'Pilih lokasi asal';
  else if (line.quantity.trim() === '' || !(qty > 0)) problem = 'Jumlah harus lebih dari 0';
  else if (!/^\d+(\.\d{1,3})?$/.test(line.quantity.trim())) problem = 'Maksimal 3 desimal';
  else if (qty > available) problem = `Stok hanya tersisa ${formatQuantity(available)} ${unit}`;
  else if (mode === 'MOVE' && !line.toLocationId) problem = 'Pilih lokasi tujuan';

  useEffect(() => {
    onProblem(line.key, problem);
  }, [line.key, problem, onProblem]);

  // Hanya satu lokasi bersetok → pilih otomatis agar alur scan cepat.
  useEffect(() => {
    if (detail && !line.locationId && stocks.length === 1) {
      onChange({ locationId: String(stocks[0]!.locationId) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail]);

  // Stok kurang selalu ditampilkan; galat isian lain baru tampil setelah pengguna menyentuh baris.
  const QTY_PROBLEMS = ['Stok hanya', 'Jumlah', 'Maksimal'];
  const isQtyProblem = problem !== null && QTY_PROBLEMS.some((p) => problem.startsWith(p));
  const qtyError =
    problem && isQtyProblem && (touched || problem.startsWith('Stok hanya')) ? problem : undefined;
  const otherNotice =
    touched && problem && !isQtyProblem && problem !== 'Memuat stok…' ? problem : null;

  return (
    <li className="space-y-3 rounded-xl border border-outline bg-surface p-3">
      <div className="flex items-start gap-3">
        <ItemPhoto photoUrl={line.item.photoUrl} alt="" className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{line.item.name}</p>
          <p className="font-mono text-xs text-foreground-muted">
            {line.item.code} · total {formatQuantity(line.item.totalStock)} {unit}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Hapus ${line.item.name}`}
          onClick={onRemove}
          leftIcon={<Trash2 className="h-4 w-4" />}
        >
          <span className="sr-only sm:not-sr-only">Hapus</span>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label={mode === 'MOVE' ? 'Lokasi asal' : 'Diambil dari lokasi'}
          placeholder="Pilih lokasi"
          value={line.locationId}
          onChange={(e) => {
            setTouched(true);
            onChange({ locationId: e.target.value });
          }}
          options={stocks.map((s) => ({
            value: String(s.locationId),
            label: `${s.locationCode} — tersedia ${formatQuantity(s.quantity)} ${unit}`,
          }))}
        />
        {mode === 'MOVE' && (
          <Select
            label="Lokasi tujuan"
            placeholder="Pilih lokasi"
            value={line.toLocationId}
            onChange={(e) => {
              setTouched(true);
              onChange({ toLocationId: e.target.value });
            }}
            options={(locations ?? [])
              .filter((l) => l.isActive && String(l.id) !== line.locationId)
              .map((l) => ({ value: String(l.id), label: `${l.code} — ${l.name}` }))}
          />
        )}
        <Input
          label={`Jumlah (${unit})`}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={line.quantity}
          onChange={(e) => {
            setTouched(true);
            onChange({ quantity: e.target.value });
          }}
          error={qtyError}
          helperText={selected ? `Tersedia ${formatQuantity(selected.quantity)} ${unit}` : undefined}
        />
        <Input
          label="Catatan baris"
          value={line.note}
          onChange={(e) => onChange({ note: e.target.value })}
          maxLength={255}
        />
      </div>
      {otherNotice && (
        <p role="status" className="text-sm text-foreground-muted">
          {otherNotice}
        </p>
      )}
    </li>
  );
}
