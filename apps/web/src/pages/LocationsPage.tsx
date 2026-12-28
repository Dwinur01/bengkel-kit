import { AlertCircle, ChevronDown, ChevronRight, MapPin, Plus, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createLocationSchema,
  updateLocationSchema,
  type LocationDetail,
  type LocationNode,
} from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import {
  useCreateLocation,
  useDeactivateLocation,
  useLocation,
  useLocationTree,
  useUpdateLocation,
} from '../api/locations';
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
  Input,
  Modal,
  Skeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatQuantity } from '../lib/format';

function filterTree(nodes: LocationNode[], showInactive: boolean): LocationNode[] {
  return nodes
    .filter((n) => showInactive || n.isActive)
    .map((n) => ({ ...n, children: filterTree(n.children, showInactive) }));
}

function TreeNode({
  node,
  depth,
  selectedId,
  collapsed,
  onSelect,
  onToggle,
}: {
  node: LocationNode;
  depth: number;
  selectedId: number | null;
  collapsed: Set<number>;
  onSelect: (id: number) => void;
  onToggle: (id: number) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isCollapsed = collapsed.has(node.id);
  const segment = node.code.split('/').pop();

  return (
    <li role="treeitem" aria-expanded={hasChildren ? !isCollapsed : undefined} aria-selected={selectedId === node.id}>
      <div
        className={`flex items-center gap-1 rounded-md ${selectedId === node.id ? 'bg-surface-variant' : 'hover:bg-surface-variant'}`}
        style={{ paddingLeft: `${depth * 16}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(node.id)}
            aria-label={isCollapsed ? `Buka ${node.name}` : `Tutup ${node.name}`}
            className="flex h-11 w-9 shrink-0 items-center justify-center text-foreground-muted"
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        ) : (
          <span className="w-9 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 py-1 pr-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">{node.name}</span>
            <span className="block truncate font-mono text-xs text-foreground-muted">{segment}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {!node.isActive && <Badge>Nonaktif</Badge>}
            <span className="rounded-full bg-surface-variant px-2 py-0.5 text-xs text-foreground-muted">
              {node.itemCount} jenis
            </span>
          </span>
        </button>
      </div>
      {hasChildren && !isCollapsed && (
        <ul role="group">
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              collapsed={collapsed}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

type FormTarget =
  | { mode: 'create'; parent: { id: number; code: string } | null }
  | { mode: 'edit'; location: LocationDetail };

function LocationFormModal({ target, onClose }: { target: FormTarget | null; onClose: () => void }) {
  const { showToast } = useToast();
  const create = useCreateLocation();
  const update = useUpdateLocation();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const open = target !== null;
  const isEdit = target?.mode === 'edit';
  const location = target?.mode === 'edit' ? target.location : null;
  const parent = target?.mode === 'create' ? target.parent : null;

  const [form, setForm] = useState({ name: '', code: '', note: '', capacity: '' });
  const [lastTarget, setLastTarget] = useState<FormTarget | null>(null);
  if (target !== lastTarget) {
    setLastTarget(target);
    setErrors({});
    setForm({
      name: location?.name ?? '',
      code: '',
      note: location?.note ?? '',
      capacity: location?.capacity ? String(location.capacity) : '',
    });
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    const capacity = form.capacity.trim() === '' ? null : Number(form.capacity);
    const parsed =
      target.mode === 'create'
        ? createLocationSchema.safeParse({
            name: form.name,
            code: form.code,
            parentId: target.parent?.id ?? null,
            note: form.note,
            capacity,
          })
        : updateLocationSchema.safeParse({ name: form.name, note: form.note, capacity });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] = issue.code === 'invalid_type' ? 'Isian tidak valid' : issue.message;
      }
      setErrors(next);
      return;
    }

    try {
      if (target.mode === 'create') {
        await create.mutateAsync(parsed.data as never);
        showToast('success', 'Lokasi ditambahkan.');
      } else {
        await update.mutateAsync({ id: target.location.id, input: parsed.data as never });
        showToast('success', 'Lokasi diperbarui.');
      }
      onClose();
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Gagal menyimpan lokasi.';
      if (err instanceof ApiClientError && err.code === 'CODE_TAKEN') setErrors({ code: message });
      else showToast('error', message);
    }
  }

  const pending = create.isPending || update.isPending;
  const pathPreview = parent
    ? `${parent.code}/${form.code.toUpperCase() || '…'}`
    : form.code.toUpperCase() || '…';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Ubah lokasi ${location?.code}` : parent ? `Tambah sub-lokasi di ${parent.code}` : 'Tambah lokasi'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} type="button">
            Batal
          </Button>
          <Button type="submit" form="location-form" isLoading={pending}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="location-form" onSubmit={submit} noValidate className="space-y-4">
        <Input label="Nama lokasi *" value={form.name} onChange={set('name')} error={errors.name} />
        {!isEdit && (
          <Input
            label="Kode *"
            className="font-mono uppercase"
            value={form.code}
            onChange={set('code')}
            error={errors.code}
            helperText={`Kode jalur lengkap: ${pathPreview}`}
            autoComplete="off"
          />
        )}
        <Input label="Catatan" value={form.note} onChange={set('note')} error={errors.note} />
        <Input
          label="Kapasitas"
          type="number"
          min={1}
          value={form.capacity}
          onChange={set('capacity')}
          error={errors.capacity}
          helperText="Opsional. Jumlah perkiraan barang yang muat."
        />
        {isEdit && (
          <p className="text-xs text-foreground-muted">
            Kode lokasi tidak dapat diubah agar QR yang sudah dicetak tetap berlaku.
          </p>
        )}
      </form>
    </Modal>
  );
}

function LocationPanel({
  id,
  onFormOpen,
  onDeactivated,
}: {
  id: number;
  onFormOpen: (t: FormTarget) => void;
  onDeactivated: () => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { data: loc, isLoading, isError } = useLocation(id);
  const deactivate = useDeactivateLocation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const canWrite = user?.role === 'ADMIN' || user?.role === 'PETUGAS';
  const isAdmin = user?.role === 'ADMIN';

  if (isLoading) return <Skeleton className="h-64 w-full" aria-label="Memuat lokasi" />;
  if (isError || !loc) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6" />}
        title="Lokasi gagal dimuat"
        description="Pilih lokasi lain atau muat ulang halaman."
      />
    );
  }

  async function handleDeactivate() {
    try {
      await deactivate.mutateAsync(id);
      showToast('success', 'Lokasi dinonaktifkan.');
      setConfirmOpen(false);
      onDeactivated();
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiClientError && err.code === 'LOCATION_NOT_EMPTY') {
        setBlockedMessage(err.message);
      } else {
        showToast('error', err instanceof ApiClientError ? err.message : 'Gagal menonaktifkan lokasi.');
      }
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>
            <span className="flex flex-wrap items-center gap-2">
              {loc.name}
              {!loc.isActive && <Badge>Nonaktif</Badge>}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Kode</dt>
              <dd className="mt-1 break-all font-mono">{loc.code}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Kapasitas</dt>
              <dd className="mt-1">{loc.capacity ?? '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Catatan</dt>
              <dd className="mt-1">{loc.note || '—'}</dd>
            </div>
          </dl>

          {canWrite && loc.isActive && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => onFormOpen({ mode: 'edit', location: loc })}>
                Ubah
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => onFormOpen({ mode: 'create', parent: { id: loc.id, code: loc.code } })}
              >
                Tambah sub-lokasi
              </Button>
              {isAdmin && (
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<PowerOff className="h-4 w-4" />}
                  onClick={() => {
                    setBlockedMessage(null);
                    setConfirmOpen(true);
                  }}
                >
                  Nonaktifkan
                </Button>
              )}
            </div>
          )}

          {blockedMessage && (
            <p role="alert" className="rounded-md border border-danger p-3 text-sm text-danger">
              {blockedMessage} Pindahkan isinya atau nonaktifkan sub-lokasi terlebih dahulu.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Isi lokasi ({loc.contents.length} jenis barang)</CardTitle>
        </CardHeader>
        <CardContent>
          {loc.contents.length === 0 ? (
            <p className="text-sm text-foreground-muted">Belum ada barang yang tercatat di lokasi ini.</p>
          ) : (
            <ul className="divide-y divide-outline">
              {loc.contents.map((c) => (
                <li key={c.itemId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link to={`/barang/${c.itemId}`} className="min-w-0 hover:underline">
                    <span className="block truncate font-medium text-foreground">{c.itemName}</span>
                    <span className="font-mono text-xs text-foreground-muted">{c.itemCode}</span>
                  </Link>
                  <span className="shrink-0 font-mono tabular-nums">
                    {formatQuantity(c.quantity)} {c.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canWrite && <QrPanel target={{ kind: 'locations', id: loc.id }} code={loc.code} />}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDeactivate}
        isLoading={deactivate.isPending}
        variant="danger"
        title={`Nonaktifkan lokasi ${loc.code}?`}
        description="Lokasi nonaktif tidak bisa dipilih untuk barang baru. Lokasi yang masih berisi stok atau punya sub-lokasi aktif tidak dapat dinonaktifkan."
        confirmLabel="Nonaktifkan"
      />
    </div>
  );
}

export function LocationsPage() {
  const { user } = useAuth();
  const { data: tree, isLoading, isError, refetch } = useLocationTree();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [showInactive, setShowInactive] = useState(false);
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const canWrite = user?.role === 'ADMIN' || user?.role === 'PETUGAS';

  const visible = tree ? filterTree(tree, showInactive) : [];

  function toggle(id: number) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Lokasi Penyimpanan</h1>
          <p className="mt-1 text-sm text-foreground-muted">Susunan rak, lantai, dan kotak tempat barang disimpan.</p>
        </div>
        {canWrite && (
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setFormTarget({ mode: 'create', parent: null })}>
            Tambah Lokasi
          </Button>
        )}
      </div>

      {isLoading && <Skeleton className="h-64 w-full" aria-label="Memuat lokasi" />}

      {isError && (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Lokasi gagal dimuat"
          description="Periksa koneksi Anda, lalu coba lagi."
          action={<Button onClick={() => refetch()}>Coba lagi</Button>}
        />
      )}

      {tree && visible.length === 0 && (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title="Belum ada lokasi"
          description="Tambahkan rak atau gudang pertama untuk mulai menata barang."
          action={
            canWrite ? (
              <Button onClick={() => setFormTarget({ mode: 'create', parent: null })}>Tambah Lokasi</Button>
            ) : undefined
          }
        />
      )}

      {tree && visible.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-3">
            <label className="mb-2 flex min-h-[44px] items-center gap-2 px-1 text-sm text-foreground-muted">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="h-4 w-4"
              />
              Tampilkan lokasi nonaktif
            </label>
            <ul role="tree" aria-label="Pohon lokasi">
              {visible.map((node) => (
                <TreeNode
                  key={node.id}
                  node={node}
                  depth={0}
                  selectedId={selectedId}
                  collapsed={collapsed}
                  onSelect={setSelectedId}
                  onToggle={toggle}
                />
              ))}
            </ul>
          </Card>

          <div>
            {selectedId === null ? (
              <EmptyState
                icon={<MapPin className="h-6 w-6" />}
                title="Pilih sebuah lokasi"
                description="Pilih lokasi di pohon untuk melihat isi, QR, dan pengaturannya."
              />
            ) : (
              <LocationPanel
                key={selectedId}
                id={selectedId}
                onFormOpen={setFormTarget}
                onDeactivated={() => undefined}
              />
            )}
          </div>
        </div>
      )}

      <LocationFormModal target={formTarget} onClose={() => setFormTarget(null)} />
    </div>
  );
}
