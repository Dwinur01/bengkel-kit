import { AlertCircle, Download, History, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  correctTransactionSchema,
  type TransactionDetail,
  type TransactionListEntry,
  type TrxType,
} from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { useLocationList } from '../api/locations';
import { useProjects } from '../api/master-data';
import {
  downloadTransactionsCsv,
  useCorrectTransaction,
  useTransaction,
  useTransactions,
  type TransactionFilters,
} from '../api/transactions';
import { Pagination } from '../components/domain/Pagination';
import { TrxTypeBadge } from '../components/domain/TrxTypeBadge';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { PURPOSE_LABEL, SOURCE_LABEL, formatDateTimeWib } from '../lib/datetime';
import { formatQuantity } from '../lib/format';
import { TRX_TYPE_LABEL } from '../lib/trx';

const PAGE_SIZE = 20;
const FILTER_KEYS = ['from', 'to', 'type', 'itemId', 'actorId', 'locationId', 'projectId', 'q'] as const;
const TYPE_OPTIONS = (Object.keys(TRX_TYPE_LABEL) as TrxType[]).map((t) => ({ value: t, label: TRX_TYPE_LABEL[t] }));

const signed = (delta: string) => {
  const n = Number(delta);
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatQuantity(Math.abs(n))}`;
};
const deltaClass = (delta: string) =>
  Number(delta) > 0 ? 'text-success' : Number(delta) < 0 ? 'text-danger' : 'text-foreground';

function purposeText(t: TransactionListEntry): string {
  if (t.purpose) {
    const extra = [t.projectName, t.projectNote].filter(Boolean).join(' — ');
    return extra ? `${PURPOSE_LABEL[t.purpose]} · ${extra}` : PURPOSE_LABEL[t.purpose];
  }
  if (t.source) return SOURCE_LABEL[t.source] + (t.referenceNo ? ` · ${t.referenceNo}` : '');
  if (t.reason) return `Alasan: ${t.reason}`;
  return t.note ?? '—';
}

function LinesSummary({ trx, max = 3 }: { trx: TransactionListEntry; max?: number }) {
  const shown = trx.lines.slice(0, max);
  return (
    <ul className="space-y-0.5">
      {shown.map((l) => (
        <li key={l.id} className="text-sm">
          <span className="font-medium text-foreground">{l.itemName}</span>{' '}
          <span className={`font-mono tabular-nums ${deltaClass(l.delta)}`}>
            {signed(l.delta)} {l.unit}
          </span>{' '}
          <span className="font-mono text-xs text-foreground-muted">{l.locationCode}</span>
        </li>
      ))}
      {trx.lines.length > max && (
        <li className="text-xs text-foreground-muted">+{trx.lines.length - max} baris lainnya</li>
      )}
    </ul>
  );
}

/* ---------- Koreksi ---------- */

function CorrectionModal({ trx, onClose }: { trx: TransactionDetail; onClose: () => void }) {
  const { showToast } = useToast();
  const correct = useCorrectTransaction();
  const [deltas, setDeltas] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const lines = trx.lines
      .filter((l) => (deltas[l.id] ?? '').trim() !== '')
      .map((l) => ({ itemId: l.itemId, locationId: l.locationId, delta: deltas[l.id]!.replace('−', '-') }));
    const parsed = correctTransactionSchema.safeParse({ reason, lines });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setError(
        first?.path[0] === 'lines' ? 'Isi selisih koreksi (bukan nol) pada minimal satu baris.' : (first?.message ?? 'Isian tidak valid.'),
      );
      return;
    }
    try {
      await correct.mutateAsync({ id: trx.id, input: parsed.data });
      showToast('success', 'Koreksi dicatat sebagai transaksi baru.');
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan koreksi.');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Buat koreksi ${trx.trxNo}`}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="correction-form" isLoading={correct.isPending}>
            Simpan koreksi
          </Button>
        </>
      }
    >
      <form id="correction-form" onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-foreground-muted">
          Transaksi asal tidak diubah. Koreksi dicatat sebagai transaksi baru yang menaut ke {trx.trxNo}.
        </p>
        <ul className="space-y-3">
          {trx.lines.map((l) => (
            <li key={l.id} className="space-y-2 rounded-lg border border-outline p-3">
              <p className="text-sm font-medium text-foreground">{l.itemName}</p>
              <p className="text-xs text-foreground-muted">
                {l.locationCode} · tercatat{' '}
                <span className={`font-mono ${deltaClass(l.delta)}`}>
                  {signed(l.delta)} {l.unit}
                </span>
              </p>
              <Input
                label={`Selisih koreksi (${l.unit})`}
                type="number"
                inputMode="decimal"
                step="any"
                placeholder="Mis. 4 atau -4"
                value={deltas[l.id] ?? ''}
                onChange={(e) => setDeltas({ ...deltas, [l.id]: e.target.value })}
                helperText="Positif menambah stok, negatif mengurangi. Kosongkan bila baris ini tidak dikoreksi."
              />
            </li>
          ))}
        </ul>
        <div className="space-y-1.5">
          <label htmlFor="correction-reason" className="text-sm font-medium text-foreground">
            Alasan koreksi *
          </label>
          <textarea
            id="correction-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            className="w-full rounded-md border border-outline-strong bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

/* ---------- Detail ---------- */

function DetailModal({
  id,
  onClose,
  onOpen,
}: {
  id: number;
  onClose: () => void;
  onOpen: (id: number) => void;
}) {
  const { user } = useAuth();
  const { data: trx, isLoading, isError } = useTransaction(id);
  const [correcting, setCorrecting] = useState(false);
  const canCorrect = user?.role === 'ADMIN' && trx && trx.type !== 'LOAN' && trx.type !== 'RETURN';

  if (correcting && trx) {
    return <CorrectionModal trx={trx} onClose={() => setCorrecting(false)} />;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={trx ? `Transaksi ${trx.trxNo}` : 'Detail transaksi'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          {canCorrect && <Button onClick={() => setCorrecting(true)}>Buat Koreksi</Button>}
        </>
      }
    >
      {isLoading && <Skeleton className="h-40 w-full" aria-label="Memuat detail transaksi" />}
      {isError && <p role="alert" className="text-sm text-danger">Detail transaksi gagal dimuat.</p>}
      {trx && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <TrxTypeBadge type={trx.type} />
            {trx.correctedBy.length > 0 && <Badge tone="warning">Telah dikoreksi</Badge>}
            <span className="text-foreground-muted">{formatDateTimeWib(trx.occurredAt)} WIB</span>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Pelaku</dt>
              <dd>{trx.actor?.name ?? trx.createdBy.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Dicatat oleh</dt>
              <dd>{trx.createdBy.name}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                Keperluan / sumber
              </dt>
              <dd>{purposeText(trx)}</dd>
            </div>
            {trx.note && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Catatan</dt>
                <dd>{trx.note}</dd>
              </div>
            )}
          </dl>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-foreground-muted">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Barang</th>
                  <th className="py-2 pr-3 font-semibold">Lokasi</th>
                  <th className="py-2 pr-3 text-right font-semibold">Jumlah</th>
                  <th className="py-2 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {trx.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3">
                      <span className="block font-medium text-foreground">{l.itemName}</span>
                      <span className="font-mono text-xs text-foreground-muted">{l.itemCode}</span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{l.locationCode}</td>
                    <td className={`py-2 pr-3 text-right font-mono tabular-nums ${deltaClass(l.delta)}`}>
                      {signed(l.delta)} {l.unit}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatQuantity(l.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {trx.corrects && (
            <p>
              Mengoreksi transaksi{' '}
              <button type="button" className="font-mono underline" onClick={() => onOpen(trx.corrects!.id)}>
                {trx.corrects.trxNo}
              </button>
              {trx.reason && <> — alasan: {trx.reason}</>}
            </p>
          )}
          {trx.correctedBy.length > 0 && (
            <div>
              <p className="font-medium text-foreground">Koreksi atas transaksi ini:</p>
              <ul className="mt-1 space-y-1">
                {trx.correctedBy.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="font-mono underline" onClick={() => onOpen(c.id)}>
                      {c.trxNo}
                    </button>
                    {c.reason && <span className="text-foreground-muted"> — {c.reason}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ---------- Halaman ---------- */

export function HistoryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMember = user?.role === 'ANGGOTA';
  const canExport = user?.role === 'ADMIN' || user?.role === 'PETUGAS';
  const [exporting, setExporting] = useState(false);

  const pageParam = Number(searchParams.get('page'));
  const filters = Object.fromEntries(
    FILTER_KEYS.map((k) => [k, searchParams.get(k) ?? '']),
  ) as unknown as TransactionFilters;
  const params = { ...filters, page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1, pageSize: PAGE_SIZE };
  const openId = Number(searchParams.get('trx')) || null;

  function setParam(key: string, value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!value || (key === 'page' && value === '1')) next.delete(key);
        else next.set(key, value);
        if (key !== 'page' && key !== 'trx') next.delete('page');
        return next;
      },
      { replace: true },
    );
  }

  const [searchText, setSearchText] = useState(filters.q);
  const debounced = useDebouncedValue(searchText.trim(), 300);
  useEffect(() => {
    if (debounced !== filters.q) setParam('q', debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const { data: locations } = useLocationList();
  const { data: projects } = useProjects();
  const { data, isLoading, isError, refetch, isFetching } = useTransactions(params);

  const hasFilter = FILTER_KEYS.some((k) => filters[k]);

  async function handleExport() {
    setExporting(true);
    try {
      await downloadTransactionsCsv(filters);
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Gagal mengekspor riwayat.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Riwayat</h1>
          <p className="mt-1 text-sm text-foreground-muted">
            {isMember
              ? 'Menampilkan transaksi milik Anda.'
              : 'Log semua transaksi stok. Transaksi tidak dapat diubah atau dihapus; kesalahan dikoreksi lewat transaksi baru.'}
          </p>
        </div>
        {canExport && (
          <Button
            variant="secondary"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExport}
            isLoading={exporting}
          >
            Ekspor CSV
          </Button>
        )}
      </div>

      <Card className="space-y-4 p-4">
        <Input
          label="Cari transaksi"
          type="search"
          placeholder="No. transaksi, barang, kode, atau catatan…"
          leftAddon={<Search className="h-4 w-4" />}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input label="Dari tanggal" type="date" value={filters.from} onChange={(e) => setParam('from', e.target.value)} />
          <Input label="Sampai tanggal" type="date" value={filters.to} onChange={(e) => setParam('to', e.target.value)} />
          <Select
            label="Jenis"
            placeholder="Semua"
            value={filters.type}
            onChange={(e) => setParam('type', e.target.value)}
            options={TYPE_OPTIONS}
          />
          <Select
            label="Lokasi"
            placeholder="Semua"
            value={filters.locationId}
            onChange={(e) => setParam('locationId', e.target.value)}
            options={(locations ?? []).map((l) => ({ value: String(l.id), label: `${l.code} — ${l.name}` }))}
          />
          <Select
            label="Proyek"
            placeholder="Semua"
            value={filters.projectId}
            onChange={(e) => setParam('projectId', e.target.value)}
            options={(projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
          />
        </div>
        {(filters.itemId || filters.actorId) && (
          <div className="flex flex-wrap gap-2">
            {filters.itemId && (
              <Button variant="secondary" size="sm" onClick={() => setParam('itemId', '')}>
                Hanya satu barang ✕
              </Button>
            )}
            {filters.actorId && (
              <Button variant="secondary" size="sm" onClick={() => setParam('actorId', '')}>
                Hanya satu pelaku ✕
              </Button>
            )}
          </div>
        )}
        {hasFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchText('');
              setSearchParams({}, { replace: true });
            }}
          >
            Hapus semua filter
          </Button>
        )}
      </Card>

      {isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat riwayat">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Riwayat gagal dimuat"
          description="Periksa koneksi Anda, lalu coba lagi."
          action={<Button onClick={() => refetch()}>Coba lagi</Button>}
        />
      )}

      {data && data.data.length === 0 && (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title={hasFilter ? 'Tidak ada transaksi yang cocok' : 'Belum ada transaksi'}
          description={
            hasFilter ? 'Ubah atau hapus filter untuk melihat lebih banyak.' : 'Transaksi akan muncul di sini setelah dicatat.'
          }
        />
      )}

      {data && data.data.length > 0 && (
        <div className={isFetching ? 'opacity-70 transition-opacity' : ''}>
          <div className="hidden overflow-x-auto rounded-xl border border-outline bg-surface md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface-variant text-left text-xs uppercase tracking-wide text-foreground-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Jenis</th>
                  <th className="px-4 py-3 font-semibold">Barang dan jumlah</th>
                  <th className="px-4 py-3 font-semibold">Pelaku</th>
                  <th className="px-4 py-3 font-semibold">Keperluan</th>
                  <th className="px-4 py-3 font-semibold">No. transaksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {data.data.map((t) => (
                  <tr key={t.id} className="cursor-pointer align-top hover:bg-surface-variant" onClick={() => setParam('trx', String(t.id))}>
                    <td className="whitespace-nowrap px-4 py-3 text-foreground-muted">{formatDateTimeWib(t.occurredAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <TrxTypeBadge type={t.type} />
                        {t.correctedByCount > 0 && <Badge tone="warning">Telah dikoreksi</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <LinesSummary trx={t} />
                    </td>
                    <td className="px-4 py-3">{t.actor?.name ?? t.createdBy.name}</td>
                    <td className="max-w-[220px] px-4 py-3 text-foreground-muted">{purposeText(t)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className="font-mono text-xs underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setParam('trx', String(t.id));
                        }}
                      >
                        {t.trxNo}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.data.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setParam('trx', String(t.id))}
                  className="w-full space-y-2 rounded-xl border border-outline bg-surface p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <TrxTypeBadge type={t.type} />
                      {t.correctedByCount > 0 && <Badge tone="warning">Telah dikoreksi</Badge>}
                    </span>
                    <span className="text-xs text-foreground-muted">{formatDateTimeWib(t.occurredAt)}</span>
                  </div>
                  <LinesSummary trx={t} max={2} />
                  <p className="text-xs text-foreground-muted">
                    {t.actor?.name ?? t.createdBy.name} · {purposeText(t)}
                  </p>
                  <p className="font-mono text-xs text-foreground-muted">{t.trxNo}</p>
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-4">
            <Pagination meta={data.meta} onPageChange={(p) => setParam('page', String(p))} noun="transaksi" />
          </div>
        </div>
      )}

      {openId !== null && (
        <DetailModal
          key={openId}
          id={openId}
          onClose={() => setParam('trx', '')}
          onOpen={(id) => setParam('trx', String(id))}
        />
      )}
    </div>
  );
}
