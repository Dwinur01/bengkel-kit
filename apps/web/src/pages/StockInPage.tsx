import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createInSchema, type TransactionResult } from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { useLocationList } from '../api/locations';
import { useCreateIn } from '../api/transactions';
import { ItemPhoto } from '../components/domain/ItemPhoto';
import { ItemPicker } from '../components/domain/ItemPicker';
import { TransactionSuccess } from '../components/domain/TransactionSuccess';
import { ReviewDialog } from '../components/domain/ReviewDialog';
import { Button, Card, Input, Select, useToast } from '../components/ui';
import { useStockLines } from '../hooks/useStockLines';
import { formatQuantity } from '../lib/format';
import { SOURCE_LABEL, localInputToIso, toLocalInputValue } from '../lib/datetime';

const SOURCE_OPTIONS = Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label }));

export function StockInPage() {
  const [searchParams] = useSearchParams();
  const prefillId = Number(searchParams.get('itemId')) || null;
  const { showToast } = useToast();
  const { data: locations } = useLocationList();
  const create = useCreateIn();
  const { lines, add, update, remove, reset, prefillNotice } = useStockLines(prefillId, { excludeTools: true });

  const [header, setHeader] = useState({
    occurredAt: toLocalInputValue(),
    source: 'PEMBELIAN',
    referenceNo: '',
    note: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<TransactionResult | null>(null);

  const activeLocations = (locations ?? []).filter((l) => l.isActive);
  const locationLabel = (id: string) => {
    const loc = activeLocations.find((l) => String(l.id) === id);
    return loc ? loc.code : '—';
  };

  function buildPayload() {
    return createInSchema.safeParse({
      occurredAt: localInputToIso(header.occurredAt),
      source: header.source,
      referenceNo: header.referenceNo,
      note: header.note,
      lines: lines.map((l) => ({
        itemId: l.item.id,
        locationId: l.locationId ? Number(l.locationId) : undefined,
        quantity: l.quantity,
        note: l.note,
      })),
    });
  }

  function lineProblems(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const l of lines) {
      if (!l.locationId) out[l.key] = 'Pilih lokasi simpan';
      else if (!(Number(l.quantity) > 0)) out[l.key] = 'Jumlah harus lebih dari 0';
      else if (!/^\d+(\.\d{1,3})?$/.test(l.quantity.trim())) out[l.key] = 'Maksimal 3 desimal';
    }
    return out;
  }

  function review() {
    const problems = lineProblems();
    const parsed = buildPayload();
    const next: Record<string, string> = { ...problems };
    if (lines.length === 0) next.form = 'Tambahkan minimal satu barang.';
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] !== 'lines') next[String(issue.path[0])] = issue.message;
      }
    }
    setErrors(next);
    if (Object.keys(next).length === 0) setConfirmOpen(true);
  }

  async function submit() {
    const parsed = buildPayload();
    if (!parsed.success) return;
    try {
      const res = await create.mutateAsync(parsed.data as never);
      setConfirmOpen(false);
      setResult(res);
      showToast('success', `Barang masuk ${res.trxNo} tersimpan.`);
    } catch (err) {
      setConfirmOpen(false);
      setErrors({ form: err instanceof ApiClientError ? err.message : 'Gagal menyimpan transaksi.' });
    }
  }

  if (result) {
    return (
      <TransactionSuccess
        result={result}
        title="Barang masuk tersimpan"
        againLabel="Catat lagi"
        onAgain={() => {
          setResult(null);
          reset();
          setHeader({ occurredAt: toLocalInputValue(), source: 'PEMBELIAN', referenceNo: '', note: '' });
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Barang Masuk</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Catat penerimaan barang. Satu transaksi bisa memuat banyak barang dan semuanya tersimpan sekaligus.
        </p>
      </div>

      {prefillNotice && (
        <p role="alert" className="rounded-md border border-warning p-3 text-sm text-foreground">
          {prefillNotice}
        </p>
      )}

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Informasi penerimaan</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Tanggal dan jam"
            type="datetime-local"
            value={header.occurredAt}
            onChange={(e) => setHeader({ ...header, occurredAt: e.target.value })}
            error={errors.occurredAt}
          />
          <Select
            label="Sumber *"
            value={header.source}
            onChange={(e) => setHeader({ ...header, source: e.target.value })}
            options={SOURCE_OPTIONS}
            error={errors.source}
          />
          <Input
            label="No. referensi"
            placeholder="Mis. nomor nota"
            value={header.referenceNo}
            onChange={(e) => setHeader({ ...header, referenceNo: e.target.value })}
            maxLength={60}
          />
          <Input
            label="Catatan"
            value={header.note}
            onChange={(e) => setHeader({ ...header, note: e.target.value })}
            maxLength={500}
          />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Barang diterima</h2>
        <ItemPicker excludeTools onSelect={(item) => add(item, { locationId: item.defaultLocation ? String(item.defaultLocation.id) : '' })} />

        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-outline p-4 text-center text-sm text-foreground-muted">
            Belum ada barang. Cari barang di atas, atau buka menu Scan untuk memindai QR.
          </p>
        ) : (
          <ul className="space-y-3">
            {lines.map((line) => (
              <li key={line.key} className="space-y-3 rounded-xl border border-outline bg-surface p-3">
                <div className="flex items-start gap-3">
                  <ItemPhoto photoUrl={line.item.photoUrl} alt="" className="h-12 w-12" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{line.item.name}</p>
                    <p className="font-mono text-xs text-foreground-muted">
                      {line.item.code} · stok saat ini {formatQuantity(line.item.totalStock)} {line.item.unit.name}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus ${line.item.name}`}
                    onClick={() => remove(line.key)}
                    leftIcon={<Trash2 className="h-4 w-4" />}
                  >
                    <span className="sr-only sm:not-sr-only">Hapus</span>
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label="Lokasi simpan *"
                    placeholder="Pilih lokasi"
                    value={line.locationId}
                    onChange={(e) => update(line.key, { locationId: e.target.value })}
                    options={activeLocations.map((l) => ({ value: String(l.id), label: `${l.code} — ${l.name}` }))}
                  />
                  <Input
                    label={`Jumlah (${line.item.unit.name}) *`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={line.quantity}
                    onChange={(e) => update(line.key, { quantity: e.target.value })}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Catatan baris"
                      value={line.note}
                      onChange={(e) => update(line.key, { note: e.target.value })}
                      maxLength={255}
                    />
                  </div>
                </div>
                {errors[line.key] && (
                  <p role="alert" className="text-sm text-danger">
                    {errors[line.key]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {errors.form && (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        )}
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={reset} disabled={lines.length === 0} leftIcon={<Plus className="h-4 w-4 rotate-45" />}>
          Kosongkan
        </Button>
        <Button onClick={review}>Tinjau dan simpan</Button>
      </div>

      <ReviewDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submit}
        isLoading={create.isPending}
        title="Simpan transaksi barang masuk?"
        confirmLabel="Simpan transaksi"
      >
        <p>
          Sumber: <strong>{SOURCE_LABEL[header.source as keyof typeof SOURCE_LABEL]}</strong>
          {header.referenceNo ? ` · ${header.referenceNo}` : ''}
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {lines.map((l) => (
            <li key={l.key}>
              {l.item.name}:{' '}
              <strong>
                +{formatQuantity(l.quantity)} {l.item.unit.name}
              </strong>{' '}
              → {locationLabel(l.locationId)}
            </li>
          ))}
        </ul>
        <p className="text-foreground-muted">
          Transaksi tidak dapat diubah atau dihapus setelah disimpan; kesalahan dikoreksi lewat riwayat.
        </p>
      </ReviewDialog>
    </div>
  );
}
