import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createMoveSchema, type TransactionResult } from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { useLocationList } from '../api/locations';
import { useCreateMove } from '../api/transactions';
import { ItemPicker } from '../components/domain/ItemPicker';
import { ReviewDialog } from '../components/domain/ReviewDialog';
import { SourceLineRow } from '../components/domain/SourceLineRow';
import { TransactionSuccess } from '../components/domain/TransactionSuccess';
import { Button, Card, Input, useToast } from '../components/ui';
import { useStockLines } from '../hooks/useStockLines';
import { localInputToIso, toLocalInputValue } from '../lib/datetime';
import { formatQuantity } from '../lib/format';

export function MovePage() {
  const [searchParams] = useSearchParams();
  const prefillId = Number(searchParams.get('itemId')) || null;
  const { showToast } = useToast();
  const create = useCreateMove();
  const { data: locations } = useLocationList();
  const { lines, add, update, remove, reset, reportProblem, hasProblem, prefillNotice } = useStockLines(prefillId, {
    excludeTools: false,
  });
  const [header, setHeader] = useState({ occurredAt: toLocalInputValue(), note: '' });
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<TransactionResult | null>(null);

  const code = (id: string) => (locations ?? []).find((l) => String(l.id) === id)?.code ?? '—';

  function buildPayload() {
    return createMoveSchema.safeParse({
      occurredAt: localInputToIso(header.occurredAt),
      note: header.note,
      lines: lines.map((l) => ({
        itemId: l.item.id,
        fromLocationId: l.locationId ? Number(l.locationId) : undefined,
        toLocationId: l.toLocationId ? Number(l.toLocationId) : undefined,
        quantity: l.quantity,
        note: l.note,
      })),
    });
  }

  function review() {
    if (lines.length === 0) return setError('Tambahkan minimal satu barang.');
    if (hasProblem) return setError('Lengkapi atau perbaiki baris barang yang bertanda merah.');
    if (!buildPayload().success) return setError('Periksa kembali isian pindah lokasi.');
    setError(null);
    setConfirmOpen(true);
  }

  async function submit() {
    const parsed = buildPayload();
    if (!parsed.success) return;
    try {
      const res = await create.mutateAsync(parsed.data as never);
      setConfirmOpen(false);
      setResult(res);
      showToast('success', `Pindah lokasi ${res.trxNo} tersimpan.`);
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan transaksi.');
    }
  }

  if (result) {
    return (
      <TransactionSuccess
        result={result}
        title="Pindah lokasi tersimpan"
        againLabel="Pindahkan lagi"
        onAgain={() => {
          setResult(null);
          reset();
          setError(null);
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Pindah Lokasi</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Pindahkan barang antar lokasi. Total stok barang tidak berubah.
        </p>
      </div>

      {prefillNotice && (
        <p role="alert" className="rounded-md border border-warning p-3 text-sm text-foreground">
          {prefillNotice}
        </p>
      )}

      <Card className="space-y-4 p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Tanggal dan jam"
            type="datetime-local"
            value={header.occurredAt}
            onChange={(e) => setHeader({ ...header, occurredAt: e.target.value })}
          />
          <Input
            label="Catatan"
            value={header.note}
            onChange={(e) => setHeader({ ...header, note: e.target.value })}
            maxLength={500}
          />
        </div>
        <ItemPicker label="Tambah barang yang dipindah" onlyInStock onSelect={(item) => add(item)} />
        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-outline p-4 text-center text-sm text-foreground-muted">
            Belum ada barang. Cari barang di atas.
          </p>
        ) : (
          <ul className="space-y-3">
            {lines.map((line) => (
              <SourceLineRow
                key={line.key}
                line={line}
                mode="MOVE"
                onChange={(patch) => update(line.key, patch)}
                onRemove={() => remove(line.key)}
                onProblem={reportProblem}
              />
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </Card>

      <div className="flex justify-end">
        <Button onClick={review} disabled={lines.length === 0}>
          Pindahkan
        </Button>
      </div>

      <ReviewDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submit}
        isLoading={create.isPending}
        title="Simpan pindah lokasi?"
        confirmLabel="Simpan transaksi"
      >
        <ul className="list-disc space-y-1 pl-5">
          {lines.map((l) => (
            <li key={l.key}>
              {l.item.name}:{' '}
              <strong>
                {formatQuantity(l.quantity)} {l.item.unit.name}
              </strong>{' '}
              dari {code(l.locationId)} ke {code(l.toLocationId)}
            </li>
          ))}
        </ul>
      </ReviewDialog>
    </div>
  );
}
