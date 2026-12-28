import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createOutSchema, type TransactionResult } from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { useProjects } from '../api/master-data';
import { useUserOptions } from '../api/scan';
import { useCreateOut } from '../api/transactions';
import { ItemPicker } from '../components/domain/ItemPicker';
import { ReviewDialog } from '../components/domain/ReviewDialog';
import { SourceLineRow } from '../components/domain/SourceLineRow';
import { TransactionSuccess } from '../components/domain/TransactionSuccess';
import { Button, Card, Input, Select, useToast } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useStockLines } from '../hooks/useStockLines';
import { PURPOSE_LABEL } from '../lib/datetime';
import { formatQuantity } from '../lib/format';

type PurposeKey = keyof typeof PURPOSE_LABEL;
const PURPOSE_OPTIONS = Object.entries(PURPOSE_LABEL).map(([value, label]) => ({ value, label }));

const NOTE_LABEL: Record<PurposeKey, string> = {
  PROYEK: 'Keterangan proyek/pekerjaan',
  PERBAIKAN: 'Keterangan perbaikan (opsional)',
  HARIAN: 'Keterangan (opsional)',
  LAINNYA: 'Keterangan *',
};

export function StockOutPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const prefillId = Number(searchParams.get('itemId')) || null;
  const { showToast } = useToast();
  const create = useCreateOut();
  const canChooseActor = user?.role === 'ADMIN' || user?.role === 'PETUGAS';
  const { data: people } = useUserOptions(canChooseActor);
  const { data: projects } = useProjects();
  const { lines, add, update, remove, reset, reportProblem, hasProblem, prefillNotice } = useStockLines(prefillId, {
    excludeTools: true,
  });

  const [header, setHeader] = useState<{ actorId: string; purpose: PurposeKey; projectId: string; projectNote: string; note: string }>({
    actorId: '',
    purpose: 'HARIAN',
    projectId: '',
    projectNote: '',
    note: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<TransactionResult | null>(null);

  const actorId = header.actorId || String(user?.id ?? '');
  const actorName =
    canChooseActor ? (people?.find((p) => String(p.id) === actorId)?.name ?? user?.name) : user?.name;

  function buildPayload() {
    return createOutSchema.safeParse({
      actorId: canChooseActor && actorId ? Number(actorId) : undefined,
      purpose: header.purpose,
      projectId: header.purpose === 'PROYEK' && header.projectId ? Number(header.projectId) : null,
      projectNote: header.projectNote,
      note: header.note,
      lines: lines.map((l) => ({
        itemId: l.item.id,
        locationId: l.locationId ? Number(l.locationId) : undefined,
        quantity: l.quantity,
        note: l.note,
      })),
    });
  }

  function review() {
    const parsed = buildPayload();
    const next: Record<string, string> = {};
    if (lines.length === 0) next.form = 'Tambahkan minimal satu barang.';
    else if (hasProblem) next.form = 'Lengkapi atau perbaiki baris barang yang bertanda merah.';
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
      showToast('success', `Barang keluar ${res.trxNo} tersimpan.`);
    } catch (err) {
      setConfirmOpen(false);
      setErrors({ form: err instanceof ApiClientError ? err.message : 'Gagal menyimpan transaksi.' });
    }
  }

  if (result) {
    return (
      <TransactionSuccess
        result={result}
        title="Barang keluar tersimpan"
        againLabel="Catat lagi"
        onAgain={() => {
          setResult(null);
          reset();
          setErrors({});
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Barang Keluar</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Catat pengambilan barang. Jumlah tidak boleh melebihi stok di lokasi asal.
        </p>
      </div>

      {prefillNotice && (
        <p role="alert" className="rounded-md border border-warning p-3 text-sm text-foreground">
          {prefillNotice}{' '}
          <Link to="/peminjaman" className="underline">
            Buka Peminjaman
          </Link>
        </p>
      )}

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Siapa dan untuk apa</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {canChooseActor ? (
            <Select
              label="Pengambil *"
              value={actorId}
              onChange={(e) => setHeader({ ...header, actorId: e.target.value })}
              options={(people ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
              error={errors.actorId}
            />
          ) : (
            <Input label="Pengambil" value={user?.name ?? ''} disabled readOnly helperText="Anggota mencatat atas nama sendiri." />
          )}
          <Select
            label="Keperluan *"
            value={header.purpose}
            onChange={(e) => setHeader({ ...header, purpose: e.target.value as PurposeKey })}
            options={PURPOSE_OPTIONS}
            error={errors.purpose}
          />
          {header.purpose === 'PROYEK' && (
            <Select
              label="Proyek"
              placeholder="Pilih proyek (opsional bila diisi keterangan)"
              value={header.projectId}
              onChange={(e) => setHeader({ ...header, projectId: e.target.value })}
              options={(projects ?? []).filter((p) => p.isActive).map((p) => ({ value: String(p.id), label: p.name }))}
              error={errors.projectId}
            />
          )}
          <Input
            label={NOTE_LABEL[header.purpose]}
            value={header.projectNote}
            onChange={(e) => setHeader({ ...header, projectNote: e.target.value })}
            error={errors.projectNote}
            maxLength={200}
          />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Barang diambil</h2>
        <ItemPicker
          excludeTools
          onlyInStock
          onSelect={(item) => add(item)}
        />
        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-outline p-4 text-center text-sm text-foreground-muted">
            Belum ada barang. Cari barang di atas, atau buka menu Scan untuk memindai QR.
          </p>
        ) : (
          <ul className="space-y-3">
            {lines.map((line) => (
              <SourceLineRow
                key={line.key}
                line={line}
                mode="OUT"
                onChange={(patch) => update(line.key, patch)}
                onRemove={() => remove(line.key)}
                onProblem={reportProblem}
              />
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
        <Button onClick={review} disabled={lines.length === 0}>
          Catat keluar
        </Button>
      </div>

      <ReviewDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submit}
        isLoading={create.isPending}
        title="Simpan transaksi barang keluar?"
        confirmLabel="Simpan transaksi"
      >
        <p>
          Pengambil: <strong>{actorName}</strong> · Keperluan: <strong>{PURPOSE_LABEL[header.purpose]}</strong>
          {header.projectNote ? ` · ${header.projectNote}` : ''}
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {lines.map((l) => (
            <li key={l.key}>
              {l.item.name}:{' '}
              <strong>
                −{formatQuantity(l.quantity)} {l.item.unit.name}
              </strong>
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
