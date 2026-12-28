import { useState } from 'react';
import {
  createCategorySchema,
  createProjectSchema,
  createUnitSchema,
  updateCategorySchema,
  updateProjectSchema,
  type CategoryDto,
  type ProjectDto,
} from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import {
  useCategories,
  useCreateCategory,
  useCreateProject,
  useCreateUnit,
  useProjects,
  useUnits,
  useUpdateCategory,
  useUpdateProject,
} from '../api/master-data';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Skeleton,
  useToast,
} from '../components/ui';

type TabKey = 'kategori' | 'satuan' | 'proyek' | 'label' | 'cadangan';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'kategori', label: 'Kategori' },
  { key: 'satuan', label: 'Satuan' },
  { key: 'proyek', label: 'Proyek' },
  { key: 'label', label: 'Label QR' },
  { key: 'cadangan', label: 'Cadangan' },
];

type Errors = Record<string, string>;

function collectErrors(issues: { code: string; message: string; path: (string | number)[] }[]): Errors {
  const out: Errors = {};
  for (const issue of issues) {
    out[String(issue.path[0] ?? 'form')] = issue.code === 'invalid_type' ? 'Isian tidak valid' : issue.message;
  }
  return out;
}

function useApiError() {
  const { showToast } = useToast();
  return (err: unknown, fallback: string) =>
    showToast('error', err instanceof ApiClientError ? err.message : fallback);
}

function ListState({
  isLoading,
  isError,
  isEmpty,
  emptyTitle,
  emptyDescription,
  children,
}: {
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  emptyTitle: string;
  emptyDescription: string;
  children: React.ReactNode;
}) {
  if (isLoading) return <Skeleton className="h-40 w-full" aria-label="Memuat data" />;
  if (isError) {
    return (
      <EmptyState title="Data gagal dimuat" description="Periksa koneksi Anda, lalu muat ulang halaman." />
    );
  }
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children}</>;
}

/* ---------- Kategori ---------- */

function CategoriesTab() {
  const { data, isLoading, isError } = useCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const { showToast } = useToast();
  const apiError = useApiError();
  const [form, setForm] = useState({ name: '', codePrefix: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [editForm, setEditForm] = useState({ name: '', codePrefix: '' });
  const [editErrors, setEditErrors] = useState<Errors>({});

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createCategorySchema.safeParse(form);
    if (!parsed.success) return setErrors(collectErrors(parsed.error.issues));
    setErrors({});
    try {
      await create.mutateAsync(parsed.data);
      setForm({ name: '', codePrefix: '' });
      showToast('success', 'Kategori ditambahkan.');
    } catch (err) {
      apiError(err, 'Gagal menambah kategori.');
    }
  }

  function startEdit(cat: CategoryDto) {
    setEditing(cat);
    setEditForm({ name: cat.name, codePrefix: cat.codePrefix });
    setEditErrors({});
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const changes: { name?: string; codePrefix?: string } = {};
    if (editForm.name !== editing.name) changes.name = editForm.name;
    if (editForm.codePrefix.toUpperCase() !== editing.codePrefix) changes.codePrefix = editForm.codePrefix;
    const parsed = updateCategorySchema.safeParse(changes);
    if (!parsed.success) {
      return setEditErrors(
        Object.keys(changes).length === 0
          ? { form: 'Tidak ada perubahan untuk disimpan.' }
          : collectErrors(parsed.error.issues),
      );
    }
    try {
      await update.mutateAsync({ id: editing.id, input: parsed.data });
      showToast('success', 'Kategori diperbarui.');
      setEditing(null);
    } catch (err) {
      apiError(err, 'Gagal menyimpan kategori.');
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-start">
          <Input
            label="Nama kategori"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={errors.name}
          />
          <Input
            label="Prefiks kode"
            className="font-mono uppercase"
            value={form.codePrefix}
            onChange={(e) => setForm({ ...form, codePrefix: e.target.value })}
            error={errors.codePrefix}
            helperText="2–6 karakter, mis. ELK"
          />
          <Button type="submit" isLoading={create.isPending} className="sm:mt-[26px]">
            Tambah
          </Button>
        </form>
      </Card>

      <ListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={!data?.length}
        emptyTitle="Belum ada kategori"
        emptyDescription="Tambahkan kategori untuk mengelompokkan barang."
      >
        <ul className="divide-y divide-outline rounded-xl border border-outline bg-surface">
          {data?.map((cat) => (
            <li key={cat.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{cat.name}</p>
                <p className="text-xs text-foreground-muted">
                  <span className="font-mono">{cat.codePrefix}-NNNN</span> · {cat.itemCount} barang
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => startEdit(cat)}>
                Ubah
              </Button>
            </li>
          ))}
        </ul>
      </ListState>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Ubah kategori"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button type="submit" form="category-edit-form" isLoading={update.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="category-edit-form" onSubmit={saveEdit} noValidate className="space-y-4">
          <Input
            label="Nama kategori"
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            error={editErrors.name}
          />
          <Input
            label="Prefiks kode"
            className="font-mono uppercase"
            value={editForm.codePrefix}
            onChange={(e) => setEditForm({ ...editForm, codePrefix: e.target.value })}
            error={editErrors.codePrefix}
            disabled={(editing?.itemCount ?? 0) > 0}
            helperText={
              (editing?.itemCount ?? 0) > 0
                ? 'Prefiks tidak dapat diganti karena sudah dipakai oleh barang.'
                : undefined
            }
          />
          {editErrors.form && (
            <p role="alert" className="text-sm text-danger">
              {editErrors.form}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}

/* ---------- Satuan ---------- */

function UnitsTab() {
  const { data, isLoading, isError } = useUnits();
  const create = useCreateUnit();
  const { showToast } = useToast();
  const apiError = useApiError();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createUnitSchema.safeParse({ name });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    try {
      await create.mutateAsync(parsed.data);
      setName('');
      showToast('success', 'Satuan ditambahkan.');
    } catch (err) {
      apiError(err, 'Gagal menambah satuan.');
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <Input label="Nama satuan" value={name} onChange={(e) => setName(e.target.value)} error={error} />
          <Button type="submit" isLoading={create.isPending} className="sm:mt-[26px]">
            Tambah
          </Button>
        </form>
      </Card>

      <ListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={!data?.length}
        emptyTitle="Belum ada satuan"
        emptyDescription="Tambahkan satuan seperti pcs, meter, atau kg."
      >
        <ul className="flex flex-wrap gap-2">
          {data?.map((u) => (
            <li key={u.id} className="rounded-full border border-outline bg-surface px-3 py-1.5 text-sm">
              {u.name}
            </li>
          ))}
        </ul>
      </ListState>
    </div>
  );
}

/* ---------- Proyek ---------- */

function ProjectsTab() {
  const { data, isLoading, isError } = useProjects();
  const create = useCreateProject();
  const update = useUpdateProject();
  const { showToast } = useToast();
  const apiError = useApiError();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<ProjectDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string>();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createProjectSchema.safeParse({ name });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    try {
      await create.mutateAsync(parsed.data);
      setName('');
      showToast('success', 'Proyek ditambahkan.');
    } catch (err) {
      apiError(err, 'Gagal menambah proyek.');
    }
  }

  async function toggle(project: ProjectDto) {
    const parsed = updateProjectSchema.parse({ isActive: !project.isActive });
    try {
      await update.mutateAsync({ id: project.id, input: parsed });
      showToast('success', project.isActive ? 'Proyek dinonaktifkan.' : 'Proyek diaktifkan.');
    } catch (err) {
      apiError(err, 'Gagal mengubah status proyek.');
    }
  }

  async function saveRename(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const parsed = updateProjectSchema.safeParse({ name: editName });
    if (!parsed.success) return setEditError(parsed.error.issues[0]?.message);
    try {
      await update.mutateAsync({ id: editing.id, input: parsed.data });
      showToast('success', 'Nama proyek diperbarui.');
      setEditing(null);
    } catch (err) {
      apiError(err, 'Gagal menyimpan proyek.');
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <Input label="Nama proyek" value={name} onChange={(e) => setName(e.target.value)} error={error} />
          <Button type="submit" isLoading={create.isPending} className="sm:mt-[26px]">
            Tambah
          </Button>
        </form>
      </Card>

      <ListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={!data?.length}
        emptyTitle="Belum ada proyek"
        emptyDescription="Tambahkan proyek agar pemakaian barang bisa dikaitkan dengannya."
      >
        <ul className="divide-y divide-outline rounded-xl border border-outline bg-surface">
          {data?.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium text-foreground">{p.name}</span>
                {!p.isActive && <Badge>Nonaktif</Badge>}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditing(p);
                    setEditName(p.name);
                    setEditError(undefined);
                  }}
                >
                  Ubah nama
                </Button>
                <Button variant="secondary" size="sm" onClick={() => toggle(p)} disabled={update.isPending}>
                  {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Ubah nama proyek"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button type="submit" form="project-edit-form" isLoading={update.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="project-edit-form" onSubmit={saveRename} noValidate>
          <Input label="Nama proyek" value={editName} onChange={(e) => setEditName(e.target.value)} error={editError} />
        </form>
      </Modal>
    </div>
  );
}

/* ---------- Halaman ---------- */

export function SettingsPage() {
  const [tab, setTab] = useState<TabKey>('kategori');
  const comingSoon = tab === 'label' || tab === 'cadangan';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Pengaturan</h1>
        <p className="mt-1 text-sm text-foreground-muted">Kelola kategori, satuan, dan proyek.</p>
      </div>

      <div role="tablist" aria-label="Bagian pengaturan" className="flex gap-1 overflow-x-auto border-b border-outline">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls="settings-panel"
            onClick={() => setTab(t.key)}
            className={`min-h-[44px] shrink-0 border-b-2 px-4 text-sm font-medium ${
              tab === t.key
                ? 'border-primary text-foreground'
                : 'border-transparent text-foreground-muted hover:text-foreground'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="settings-panel" aria-labelledby={`tab-${tab}`}>
        {tab === 'kategori' && <CategoriesTab />}
        {tab === 'satuan' && <UnitsTab />}
        {tab === 'proyek' && <ProjectsTab />}
        {comingSoon && (
          <EmptyState
            title="Segera hadir"
            description="Bagian ini akan tersedia pada fase berikutnya."
          />
        )}
      </div>
    </div>
  );
}
