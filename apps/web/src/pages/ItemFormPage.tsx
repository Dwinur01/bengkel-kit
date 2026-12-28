import { ImagePlus, Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createItemSchema,
  itemCodeSchema,
  updateItemSchema,
  type ItemDetail,
} from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { checkItemCode, uploadItemPhoto, useCreateItem, useItem, useUpdateItem } from '../api/items';
import { useLocationList } from '../api/locations';
import { useCategories, useUnits } from '../api/master-data';
import { ItemPhoto } from '../components/domain/ItemPhoto';
import { Button, Card, EmptyState, Input, Select, Skeleton, useToast } from '../components/ui';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface FormValues {
  name: string;
  categoryId: string;
  unitId: string;
  kind: 'CONSUMABLE' | 'TOOL';
  description: string;
  minStock: string;
  price: string;
  supplier: string;
  condition: 'BAIK' | 'PERLU_SERVIS' | 'RUSAK';
  defaultLocationId: string;
  code: string;
  initialStock: string;
}

type CodeState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

function toDefaults(item?: ItemDetail): FormValues {
  return {
    name: item?.name ?? '',
    categoryId: item ? String(item.category.id) : '',
    unitId: item ? String(item.unit.id) : '',
    kind: item?.kind ?? 'CONSUMABLE',
    description: item?.description ?? '',
    minStock: item ? String(Number(item.minStock)) : '0',
    price: item?.price ?? '',
    supplier: item?.supplier ?? '',
    condition: item?.condition ?? 'BAIK',
    defaultLocationId: item?.defaultLocation ? String(item.defaultLocation.id) : '',
    code: item?.code ?? '',
    initialStock: '',
  };
}

/** Pesan galat Zod bawaan berbahasa Inggris diganti agar konsisten dengan antarmuka. */
function localizeIssue(issue: { code: string; message: string; received?: unknown }) {
  if (issue.code === 'invalid_type') {
    return issue.received === 'undefined' || issue.received === 'null' ? 'Wajib diisi' : 'Isian tidak valid';
  }
  return issue.message;
}

function toNumberOrUndefined(value: string) {
  return value === '' ? undefined : Number(value);
}

export function ItemFormPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const { data: item, isLoading, error } = useItem(editId);

  if (editId !== null) {
    if (error instanceof ApiClientError && error.status === 404) {
      return (
        <EmptyState
          title="Barang tidak ditemukan"
          description="Barang yang akan diubah tidak ada."
          action={
            <Link to="/barang">
              <Button variant="secondary">Kembali ke daftar barang</Button>
            </Link>
          }
        />
      );
    }
    if (isLoading || !item) {
      return <Skeleton className="h-96 w-full" aria-label="Memuat formulir" />;
    }
  }
  return <ItemForm item={item} />;
}

function ItemForm({ item }: { item?: ItemDetail }) {
  const isEdit = Boolean(item);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { data: categories } = useCategories();
  const { data: units } = useUnits();
  const { data: locations } = useLocationList();
  const createItem = useCreateItem();
  const updateItem = useUpdateItem();

  const {
    register,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ defaultValues: toDefaults(item) });

  const kind = watch('kind');
  const categoryId = watch('categoryId');
  const codeValue = watch('code');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoPreview = useMemo(() => (photoFile ? URL.createObjectURL(photoFile) : null), [photoFile]);
  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  // Cek keunikan kode langsung (ITEM-02), ditunda 400 ms agar tidak membanjiri server.
  const [codeState, setCodeState] = useState<CodeState>('idle');
  const debouncedCode = useDebouncedValue(codeValue.trim().toUpperCase(), 400);
  useEffect(() => {
    if (!debouncedCode || debouncedCode === item?.code) {
      setCodeState('idle');
      return;
    }
    if (!itemCodeSchema.safeParse(debouncedCode).success) {
      setCodeState('invalid');
      return;
    }
    let cancelled = false;
    setCodeState('checking');
    checkItemCode(debouncedCode, item?.id)
      .then((res) => {
        if (!cancelled) setCodeState(res.available ? 'available' : 'taken');
      })
      .catch(() => {
        if (!cancelled) setCodeState('idle');
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedCode, item?.code, item?.id]);

  const prefix = categories?.find((c) => String(c.id) === categoryId)?.codePrefix;
  const codeError =
    errors.code?.message ??
    (codeState === 'taken'
      ? 'Kode sudah dipakai barang lain'
      : codeState === 'invalid'
        ? 'Kode 2–29 karakter: huruf, angka, dan strip'
        : undefined);
  const codeHelper =
    codeState === 'available'
      ? 'Kode tersedia'
      : codeState === 'checking'
        ? 'Memeriksa kode…'
        : isEdit
          ? undefined
          : prefix
            ? `Kosongkan agar dibuat otomatis (${prefix}-0001, …)`
            : 'Kosongkan agar dibuat otomatis dari prefiks kategori';

  function handlePhotoChange(file: File | undefined) {
    setPhotoError(null);
    if (!file) return setPhotoFile(null);
    if (!PHOTO_TYPES.includes(file.type)) {
      setPhotoError('Foto harus berformat JPG, PNG, atau WebP.');
      return setPhotoFile(null);
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Ukuran foto maksimal 5 MB.');
      return setPhotoFile(null);
    }
    setPhotoFile(file);
  }

  async function onSubmit(values: FormValues) {
    clearErrors();
    if (codeState === 'taken') {
      setError('code', { message: 'Kode sudah dipakai barang lain' });
      return;
    }

    const common = {
      name: values.name,
      categoryId: toNumberOrUndefined(values.categoryId),
      unitId: toNumberOrUndefined(values.unitId),
      kind: values.kind,
      description: values.description,
      minStock: values.minStock === '' ? '0' : values.minStock,
      price: values.price.trim() === '' ? null : values.price.trim(),
      supplier: values.supplier,
      condition: values.condition,
      defaultLocationId: toNumberOrUndefined(values.defaultLocationId) ?? null,
    };

    const parsed = isEdit
      ? updateItemSchema.safeParse({ ...common, code: values.code })
      : createItemSchema.safeParse({
          ...common,
          code: values.code.trim() === '' ? null : values.code,
          initialStock: values.initialStock.trim() === '' ? null : values.initialStock,
        });

    if (!parsed.success) {
      let general = false;
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && field in values) {
          setError(field as keyof FormValues, { message: localizeIssue(issue) });
        } else {
          general = true;
        }
      }
      if (general) showToast('error', 'Periksa kembali isian formulir.');
      return;
    }

    try {
      const saved = isEdit
        ? await updateItem.mutateAsync({ id: item!.id, input: parsed.data as never })
        : await createItem.mutateAsync(parsed.data as never);

      if (photoFile) {
        try {
          await uploadItemPhoto(saved.id, photoFile);
        } catch (err) {
          showToast(
            'warning',
            `Barang tersimpan, tetapi foto gagal diunggah: ${err instanceof ApiClientError ? err.message : 'coba lagi dari halaman ubah.'}`,
          );
        }
      }
      showToast('success', isEdit ? 'Perubahan barang disimpan.' : `Barang ${saved.code} ditambahkan.`);
      navigate(`/barang/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'CODE_TAKEN') {
        setCodeState('taken');
        setError('code', { message: err.message });
        return;
      }
      showToast('error', err instanceof ApiClientError ? err.message : 'Gagal menyimpan barang.');
    }
  }

  const currentPhoto = photoPreview ?? item?.photoUrl ?? null;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">
          {isEdit ? 'Ubah Barang' : 'Tambah Barang'}
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          {isEdit ? `${item!.code} — ${item!.name}` : 'Isi data barang. Kolom bertanda * wajib diisi.'}
        </p>
      </div>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Informasi dasar</h2>
        <Input label="Nama barang *" error={errors.name?.message} {...register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Kategori *"
            placeholder="Pilih kategori"
            error={errors.categoryId?.message}
            options={(categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            {...register('categoryId')}
          />
          <Select
            label="Satuan *"
            placeholder="Pilih satuan"
            error={errors.unitId?.message}
            options={(units ?? []).map((u) => ({ value: String(u.id), label: u.name }))}
            {...register('unitId')}
          />
          <Select
            label="Jenis *"
            error={errors.kind?.message}
            options={[
              { value: 'CONSUMABLE', label: 'Bahan habis pakai' },
              { value: 'TOOL', label: 'Alat (bisa dipinjam)' },
            ]}
            {...register('kind')}
          />
          {kind === 'TOOL' && (
            <Select
              label="Kondisi alat"
              error={errors.condition?.message}
              options={[
                { value: 'BAIK', label: 'Baik' },
                { value: 'PERLU_SERVIS', label: 'Perlu servis' },
                { value: 'RUSAK', label: 'Rusak' },
              ]}
              {...register('condition')}
            />
          )}
        </div>
        <Input
          label="Kode barang"
          className="font-mono uppercase"
          error={codeError}
          helperText={codeHelper}
          autoComplete="off"
          {...register('code')}
        />
      </Card>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Stok dan lokasi</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Stok minimum"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            error={errors.minStock?.message}
            helperText="Di bawah atau sama dengan angka ini, barang berstatus Menipis."
            {...register('minStock')}
          />
          <Select
            label={isEdit ? 'Lokasi bawaan' : 'Lokasi penyimpanan'}
            placeholder="Pilih lokasi"
            error={errors.defaultLocationId?.message}
            options={(locations ?? [])
              .filter((l) => l.isActive)
              .map((l) => ({ value: String(l.id), label: `${l.code} — ${l.name}` }))}
            {...register('defaultLocationId')}
          />
          {!isEdit && (
            <Input
              label="Stok awal"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              error={errors.initialStock?.message}
              helperText={
                kind === 'TOOL'
                  ? 'Alat dicatat satu unit per barang: isi 1 atau kosongkan.'
                  : 'Opsional. Dicatat sebagai transaksi stok awal di lokasi di atas.'
              }
              {...register('initialStock')}
            />
          )}
        </div>
        {isEdit && (
          <p className="flex items-start gap-2 rounded-md bg-surface-variant p-3 text-sm text-foreground-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Jumlah stok tidak dapat diubah dari formulir ini. Stok berubah lewat transaksi (barang masuk,
            keluar, pindah, atau koreksi).
          </p>
        )}
      </Card>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Detail tambahan</h2>
        <div className="space-y-1.5">
          <label htmlFor="description" className="text-sm font-medium text-foreground">
            Deskripsi
          </label>
          <textarea
            id="description"
            rows={4}
            className="w-full rounded-md border border-outline-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            {...register('description')}
          />
          {errors.description?.message && (
            <p role="alert" className="text-sm text-danger">
              {errors.description.message}
            </p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Harga satuan (Rp)"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            error={errors.price?.message}
            {...register('price')}
          />
          <Input label="Pemasok" error={errors.supplier?.message} {...register('supplier')} />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Foto barang</h2>
        <div className="flex items-center gap-4">
          <ItemPhoto
            photoUrl={currentPhoto}
            alt={photoPreview ? 'Pratinjau foto baru' : (item?.name ?? 'Foto barang')}
            className="h-24 w-24"
          />
          <div className="space-y-2">
            <label
              htmlFor="photo"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border border-outline-strong bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-variant focus-within:ring-2 focus-within:ring-primary"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {currentPhoto ? 'Ganti foto' : 'Pilih foto'}
              <input
                id="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => handlePhotoChange(e.target.files?.[0])}
              />
            </label>
            <p className="text-xs text-foreground-muted">JPG, PNG, atau WebP. Maksimal 5 MB.</p>
            {photoError && (
              <p role="alert" className="text-sm text-danger">
                {photoError}
              </p>
            )}
          </div>
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link to={isEdit ? `/barang/${item!.id}` : '/barang'}>
          <Button type="button" variant="secondary" className="w-full sm:w-auto">
            Batal
          </Button>
        </Link>
        <Button type="submit" isLoading={isSubmitting} className="w-full sm:w-auto">
          {isEdit ? 'Simpan Perubahan' : 'Simpan Barang'}
        </Button>
      </div>
    </form>
  );
}
