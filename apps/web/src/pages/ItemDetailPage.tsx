import { AlertCircle, ArrowLeft, Pencil, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiClientError } from '../api/client';
import { useDeactivateItem, useItem } from '../api/items';
import { ItemPhoto } from '../components/domain/ItemPhoto';
import { ItemTimeline } from '../components/domain/ItemTimeline';
import { QrPanel } from '../components/domain/QrPanel';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  StatusBadge,
  useToast,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatDate, formatQuantity } from '../lib/format';

const CONDITION_LABEL = { BAIK: 'Baik', PERLU_SERVIS: 'Perlu servis', RUSAK: 'Rusak' } as const;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">{label}</dt>
      <dd className="mt-1 text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function ItemDetailPage() {
  const { id } = useParams();
  const itemId = Number(id);
  const validId = Number.isInteger(itemId) && itemId > 0;
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { data: item, isLoading, error, refetch } = useItem(validId ? itemId : null);
  const deactivate = useDeactivateItem();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tab, setTab] = useState<'riwayat' | 'lampiran'>('riwayat');

  const canWrite = user?.role === 'ADMIN' || user?.role === 'PETUGAS';
  const isAdmin = user?.role === 'ADMIN';

  if (!validId || (error instanceof ApiClientError && error.status === 404)) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6" />}
        title="Barang tidak ditemukan"
        description="Barang yang Anda cari tidak ada atau sudah dihapus dari daftar."
        action={
          <Link to="/barang">
            <Button variant="secondary">Kembali ke daftar barang</Button>
          </Link>
        }
      />
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6" />}
        title="Barang gagal dimuat"
        description="Periksa koneksi Anda, lalu coba lagi."
        action={<Button onClick={() => refetch()}>Coba lagi</Button>}
      />
    );
  }

  if (isLoading || !item) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Memuat barang">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  async function handleDeactivate() {
    try {
      await deactivate.mutateAsync(itemId);
      showToast('success', 'Barang dinonaktifkan.');
      setConfirmOpen(false);
      navigate('/barang');
    } catch (err) {
      showToast('error', err instanceof ApiClientError ? err.message : 'Gagal menonaktifkan barang.');
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/barang"
        className="inline-flex items-center gap-1.5 text-sm text-foreground-muted hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Daftar barang
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <ItemPhoto photoUrl={item.photoUrl} alt={item.name} className="h-20 w-20 sm:h-24 sm:w-24" />
          <div className="min-w-0 space-y-2">
            <h1 className="break-words text-2xl font-semibold text-foreground sm:text-[28px]">{item.name}</h1>
            <p className="font-mono text-sm text-foreground-muted">{item.code}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={item.stockStatus} />
              {item.kind === 'TOOL' && <StatusBadge status="TOOL" />}
              {!item.isActive && <Badge>Nonaktif</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {item.isActive && item.kind === 'CONSUMABLE' && Number(item.totalStock) > 0 && (
            <Link to={`/keluar?itemId=${item.id}`}>
              <Button>Catat Keluar</Button>
            </Link>
          )}
          {canWrite && item.isActive && item.kind === 'CONSUMABLE' && (
            <Link to={`/masuk?itemId=${item.id}`}>
              <Button variant="secondary">Catat Masuk</Button>
            </Link>
          )}
          {canWrite && item.isActive && Number(item.totalStock) > 0 && (
            <Link to={`/pindah?itemId=${item.id}`}>
              <Button variant="secondary">Pindah</Button>
            </Link>
          )}
          {canWrite && (
            <Link to={`/barang/${item.id}/edit`}>
              <Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>
                Ubah
              </Button>
            </Link>
          )}
          {isAdmin && item.isActive && (
            <Button variant="danger" leftIcon={<PowerOff className="h-4 w-4" />} onClick={() => setConfirmOpen(true)}>
              Nonaktifkan
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Informasi barang</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Field label="Kategori">{item.category.name}</Field>
                <Field label="Satuan">{item.unit.name}</Field>
                <Field label="Jenis">{item.kind === 'TOOL' ? 'Alat' : 'Bahan habis pakai'}</Field>
                <Field label="Stok minimum">
                  {formatQuantity(item.minStock)} {item.unit.name}
                </Field>
                <Field label="Lokasi bawaan">
                  {item.defaultLocation ? (
                    <span className="font-mono text-xs">
                      {item.defaultLocation.code} — {item.defaultLocation.name}
                    </span>
                  ) : (
                    '—'
                  )}
                </Field>
                {item.kind === 'TOOL' && <Field label="Kondisi">{CONDITION_LABEL[item.condition]}</Field>}
                <Field label="Harga">{item.price ? formatCurrency(item.price) : '—'}</Field>
                <Field label="Pemasok">{item.supplier || '—'}</Field>
                <div className="sm:col-span-2">
                  <Field label="Deskripsi">
                    <span className="whitespace-pre-line">{item.description || '—'}</span>
                  </Field>
                </div>
                <Field label="Dibuat">{formatDate(item.createdAt)}</Field>
                <Field label="Diperbarui">{formatDate(item.updatedAt)}</Field>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stok per lokasi</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-foreground-muted">
                Total:{' '}
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {formatQuantity(item.totalStock)} {item.unit.name}
                </span>
              </p>
              {item.stocks.length === 0 ? (
                <p className="text-sm text-foreground-muted">Belum ada stok tercatat di lokasi mana pun.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-foreground-muted">
                      <tr>
                        <th className="py-2 pr-4 font-semibold">Lokasi</th>
                        <th className="py-2 text-right font-semibold">Jumlah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline">
                      {item.stocks.map((s) => (
                        <tr key={s.locationId}>
                          <td className="py-2 pr-4">
                            <span className="font-mono text-xs">{s.locationCode}</span>
                            <span className="text-foreground-muted"> — {s.locationName}</span>
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {formatQuantity(s.quantity)} {item.unit.name}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <div role="tablist" aria-label="Riwayat dan lampiran" className="flex gap-1 border-b border-outline px-4">
              {(['riwayat', 'lampiran'] as const).map((key) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`min-h-[44px] border-b-2 px-3 text-sm font-medium ${
                    tab === key
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-foreground-muted hover:text-foreground'
                  }`}
                >
                  {key === 'riwayat' ? 'Riwayat' : 'Lampiran'}
                </button>
              ))}
            </div>
            <CardContent>
              <div role="tabpanel">
                {tab === 'riwayat' ? (
                  <ItemTimeline itemId={item.id} unit={item.unit.name} />
                ) : (
                  <p className="py-6 text-center text-sm text-foreground-muted">
                    Segera hadir. Lampiran barang akan tersedia pada fase berikutnya.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {canWrite && (
          <div>
            <QrPanel target={{ kind: 'items', id: item.id }} code={item.code} />
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDeactivate}
        isLoading={deactivate.isPending}
        variant="danger"
        title="Nonaktifkan barang?"
        description={`"${item.name}" tidak akan muncul di daftar bawaan dan tidak bisa dipakai untuk transaksi baru. Riwayatnya tetap tersimpan.`}
        confirmLabel="Nonaktifkan"
      />
    </div>
  );
}
