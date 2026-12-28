import { AlertCircle, PackageSearch, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useItems, type ItemListParams } from '../api/items';
import { useLocationList } from '../api/locations';
import { useCategories } from '../api/master-data';
import { ItemPhoto } from '../components/domain/ItemPhoto';
import { Pagination } from '../components/domain/Pagination';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton, StatusBadge } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatQuantity } from '../lib/format';

const PAGE_SIZE = 20;
const DEFAULTS = { sort: 'name', isActive: 'true' } as const;

const KIND_OPTIONS = [
  { value: 'CONSUMABLE', label: 'Bahan habis pakai' },
  { value: 'TOOL', label: 'Alat' },
];
const STOCK_OPTIONS = [
  { value: 'AMAN', label: 'Aman' },
  { value: 'MENIPIS', label: 'Menipis' },
  { value: 'HABIS', label: 'Habis' },
];
const ACTIVE_OPTIONS = [
  { value: 'true', label: 'Aktif' },
  { value: 'false', label: 'Nonaktif' },
  { value: 'all', label: 'Semua' },
];
const SORT_OPTIONS = [
  { value: 'name', label: 'Nama A–Z' },
  { value: '-name', label: 'Nama Z–A' },
  { value: 'code', label: 'Kode A–Z' },
  { value: '-code', label: 'Kode Z–A' },
  { value: '-createdAt', label: 'Terbaru' },
  { value: 'createdAt', label: 'Terlama' },
];

export function ItemsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canWrite = user?.role === 'ADMIN' || user?.role === 'PETUGAS';

  const pageParam = Number(searchParams.get('page'));
  const params: ItemListParams = {
    page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1,
    pageSize: PAGE_SIZE,
    q: searchParams.get('q') ?? '',
    categoryId: searchParams.get('categoryId') ?? '',
    kind: searchParams.get('kind') ?? '',
    locationId: searchParams.get('locationId') ?? '',
    stockStatus: searchParams.get('stockStatus') ?? '',
    isActive: searchParams.get('isActive') ?? DEFAULTS.isActive,
    sort: searchParams.get('sort') ?? DEFAULTS.sort,
  };

  /** Semua filter hidup di query URL agar bisa dibagikan dan bertahan saat dimuat ulang. */
  function setParam(key: string, value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const isDefault = DEFAULTS[key as keyof typeof DEFAULTS] === value;
        if (!value || isDefault || (key === 'page' && value === '1')) next.delete(key);
        else next.set(key, value);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: true },
    );
  }

  const [searchText, setSearchText] = useState(params.q);
  const debouncedSearch = useDebouncedValue(searchText.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== params.q) setParam('q', debouncedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const { data: categories } = useCategories();
  const { data: locations } = useLocationList();
  const { data, isLoading, isError, refetch, isFetching } = useItems(params);

  const hasFilter = Boolean(
    params.q || params.categoryId || params.kind || params.locationId || params.stockStatus,
  );

  function resetFilters() {
    setSearchText('');
    setSearchParams({}, { replace: true });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Barang</h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Master data barang, stok total, dan lokasi penyimpanan.
          </p>
        </div>
        {canWrite && (
          <Link to="/barang/baru">
            <Button leftIcon={<Plus className="h-4 w-4" />}>Tambah Barang</Button>
          </Link>
        )}
      </div>

      <Card className="space-y-4 p-4">
        <Input
          label="Cari barang"
          type="search"
          placeholder="Nama, kode, atau lokasi…"
          leftAddon={<Search className="h-4 w-4" />}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Select
            label="Kategori"
            placeholder="Semua"
            value={params.categoryId}
            onChange={(e) => setParam('categoryId', e.target.value)}
            options={(categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
          />
          <Select
            label="Jenis"
            placeholder="Semua"
            value={params.kind}
            onChange={(e) => setParam('kind', e.target.value)}
            options={KIND_OPTIONS}
          />
          <Select
            label="Status stok"
            placeholder="Semua"
            value={params.stockStatus}
            onChange={(e) => setParam('stockStatus', e.target.value)}
            options={STOCK_OPTIONS}
          />
          <Select
            label="Lokasi"
            placeholder="Semua"
            value={params.locationId}
            onChange={(e) => setParam('locationId', e.target.value)}
            options={(locations ?? []).map((l) => ({
              value: String(l.id),
              label: `${l.code} — ${l.name}`,
            }))}
          />
          <Select
            label="Status barang"
            value={params.isActive}
            onChange={(e) => setParam('isActive', e.target.value)}
            options={ACTIVE_OPTIONS}
          />
          <Select
            label="Urutkan"
            value={params.sort}
            onChange={(e) => setParam('sort', e.target.value)}
            options={SORT_OPTIONS}
          />
        </div>
        {hasFilter && (
          <div>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Hapus semua filter
            </Button>
          </div>
        )}
      </Card>

      {isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat daftar barang">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Daftar barang gagal dimuat"
          description="Periksa koneksi Anda, lalu coba lagi."
          action={<Button onClick={() => refetch()}>Coba lagi</Button>}
        />
      )}

      {data && data.data.length === 0 && (
        <EmptyState
          icon={<PackageSearch className="h-6 w-6" />}
          title={hasFilter ? 'Tidak ada barang yang cocok' : 'Belum ada barang'}
          description={
            hasFilter
              ? 'Ubah kata kunci atau hapus filter untuk melihat lebih banyak barang.'
              : 'Tambahkan barang pertama untuk mulai mencatat stok.'
          }
          action={
            hasFilter ? (
              <Button variant="secondary" onClick={resetFilters}>
                Hapus filter
              </Button>
            ) : canWrite ? (
              <Link to="/barang/baru">
                <Button>Tambah Barang</Button>
              </Link>
            ) : undefined
          }
        />
      )}

      {data && data.data.length > 0 && (
        <div className={isFetching ? 'opacity-70 transition-opacity' : ''}>
          {/* Tabel untuk layar lebar */}
          <div className="hidden overflow-x-auto rounded-xl border border-outline bg-surface md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface-variant text-left text-xs uppercase tracking-wide text-foreground-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Barang</th>
                  <th className="px-4 py-3 font-semibold">Kategori</th>
                  <th className="px-4 py-3 text-right font-semibold">Stok</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Lokasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {data.data.map((item) => (
                  <tr
                    key={item.id}
                    className="cursor-pointer hover:bg-surface-variant"
                    onClick={() => navigate(`/barang/${item.id}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ItemPhoto photoUrl={item.photoUrl} alt={item.name} />
                        <div className="min-w-0">
                          <Link
                            to={`/barang/${item.id}`}
                            className="font-semibold text-foreground hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {item.name}
                          </Link>
                          <p className="font-mono text-xs text-foreground-muted">{item.code}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground-muted">{item.category.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                      {formatQuantity(item.totalStock)} {item.unit.name}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={item.stockStatus} />
                        {item.kind === 'TOOL' && <StatusBadge status="TOOL" />}
                        {!item.isActive && <Badge>Nonaktif</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-foreground-muted">
                      {item.defaultLocation?.code ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Kartu untuk layar kecil */}
          <ul className="space-y-3 md:hidden">
            {data.data.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/barang/${item.id}`}
                  className="flex gap-3 rounded-xl border border-outline bg-surface p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ItemPhoto photoUrl={item.photoUrl} alt={item.name} className="h-16 w-16" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-semibold text-foreground">{item.name}</p>
                    <p className="font-mono text-xs text-foreground-muted">
                      {item.code} · {item.category.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={item.stockStatus} />
                      {item.kind === 'TOOL' && <StatusBadge status="TOOL" />}
                      {!item.isActive && <Badge>Nonaktif</Badge>}
                    </div>
                    <p className="text-sm text-foreground">
                      <span className="font-mono font-semibold tabular-nums">
                        {formatQuantity(item.totalStock)}
                      </span>{' '}
                      {item.unit.name}
                      {item.defaultLocation && (
                        <span className="text-foreground-muted"> · {item.defaultLocation.code}</span>
                      )}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-4">
            <Pagination meta={data.meta} onPageChange={(p) => setParam('page', String(p))} />
          </div>
        </div>
      )}
    </div>
  );
}
