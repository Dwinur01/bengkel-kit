import { z } from 'zod';

/* ---------- Enum & helper ---------- */

export const ItemKindSchema = z.enum(['CONSUMABLE', 'TOOL']);
export type ItemKind = z.infer<typeof ItemKindSchema>;

export const ItemConditionSchema = z.enum(['BAIK', 'PERLU_SERVIS', 'RUSAK']);
export type ItemCondition = z.infer<typeof ItemConditionSchema>;

export const StockStatusSchema = z.enum(['AMAN', 'MENIPIS', 'HABIS']);
export type StockStatus = z.infer<typeof StockStatusSchema>;

export const ITEM_SORT_VALUES = [
  'name',
  '-name',
  'code',
  '-code',
  'createdAt',
  '-createdAt',
] as const;
export const ItemSortSchema = z.enum(ITEM_SORT_VALUES);
export type ItemSort = z.infer<typeof ItemSortSchema>;

/** Jumlah desimal maks. 3 digit (BR-10). Menerima angka atau string, keluaran string. */
function decimalString(maxDecimals: number, maxIntDigits: number, label: string) {
  const pattern = new RegExp(`^\\d{1,${maxIntDigits}}(\\.\\d{1,${maxDecimals}})?$`);
  return z
    .union([z.number(), z.string()])
    .transform((v) => (typeof v === 'number' ? String(v) : v.trim()))
    .refine((v) => pattern.test(v), {
      message: `${label} harus berupa angka tidak negatif dengan maksimal ${maxDecimals} desimal`,
    });
}

export const quantitySchema = decimalString(3, 9, 'Jumlah');
export const priceSchema = decimalString(2, 12, 'Harga');

function isPositive(value: string) {
  return Number(value) > 0;
}

/** Spasi pinggir dipangkas; string kosong dianggap null. `undefined` tetap undefined. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

/* ---------- Kategori, satuan, proyek ---------- */

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80),
    codePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,6}$/, 'Prefiks 2–6 karakter huruf atau angka'),
  })
  .strict();
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(80).optional(),
    codePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,6}$/, 'Prefiks 2–6 karakter huruf atau angka')
      .optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Minimal satu kolom harus diisi' });
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const createUnitSchema = z
  .object({ name: z.string().trim().min(1, 'Nama satuan wajib diisi').max(30) })
  .strict();
export type CreateUnitInput = z.infer<typeof createUnitSchema>;

export const createProjectSchema = z
  .object({ name: z.string().trim().min(2, 'Nama proyek minimal 2 karakter').max(120) })
  .strict();
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama proyek minimal 2 karakter').max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Minimal satu kolom harus diisi' });
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const listProjectsQuerySchema = z.object({
  active: z.enum(['true', 'false']).optional(),
});

/* ---------- Lokasi ---------- */

/** Segmen kode lokasi, mis. `K3`. Jalur penuh disusun server (`RAK-A/L2/K3`). */
export const locationSegmentSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{1,20}$/, 'Kode 1–20 karakter: huruf, angka, strip, atau garis bawah');

export const createLocationSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama lokasi wajib diisi').max(80),
    code: locationSegmentSchema,
    parentId: z.number().int().positive().nullable().optional(),
    note: optionalText(255),
    capacity: z.number().int().positive().nullable().optional(),
  })
  .strict();
export type CreateLocationInput = z.infer<typeof createLocationSchema>;

export const updateLocationSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama lokasi wajib diisi').max(80).optional(),
    note: optionalText(255),
    capacity: z.number().int().positive().nullable().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Minimal satu kolom harus diisi' });
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;

export const listLocationsQuerySchema = z.object({
  flat: z.enum(['true', 'false']).optional(),
});

/* ---------- Barang ---------- */

export const itemCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9-]{1,28}$/,
    'Kode 2–29 karakter: huruf, angka, dan strip (tidak boleh diawali strip)',
  );

const itemFields = {
  name: z.string().trim().min(2, 'Nama barang minimal 2 karakter').max(160),
  categoryId: z.number().int().positive(),
  unitId: z.number().int().positive(),
  kind: ItemKindSchema,
  description: optionalText(5000),
  minStock: quantitySchema,
  price: priceSchema.nullable().optional(),
  supplier: optionalText(120),
  condition: ItemConditionSchema,
  defaultLocationId: z.number().int().positive().nullable().optional(),
};

export const createItemSchema = z
  .object({
    ...itemFields,
    kind: itemFields.kind.default('CONSUMABLE'),
    minStock: itemFields.minStock.default('0'),
    condition: itemFields.condition.default('BAIK'),
    /** `null`/kosong → kode dibuat otomatis (`PREFIKS-NNNN`). */
    code: itemCodeSchema.nullable().optional(),
    /** Stok awal → transaksi OPENING di `defaultLocationId`. */
    initialStock: quantitySchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasStock = data.initialStock != null && isPositive(data.initialStock);
    if (data.initialStock != null && !hasStock && Number(data.initialStock) !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialStock'],
        message: 'Stok awal tidak boleh negatif',
      });
    }
    if (hasStock && !data.defaultLocationId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['defaultLocationId'],
        message: 'Lokasi wajib dipilih bila stok awal diisi',
      });
    }
    if (hasStock && data.kind === 'TOOL' && Number(data.initialStock) !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialStock'],
        message: 'Alat dicatat satu unit per barang: stok awal harus 1',
      });
    }
  });
export type CreateItemInput = z.input<typeof createItemSchema>;
export type CreateItemData = z.output<typeof createItemSchema>;

/** Pembaruan data barang. Field stok sengaja tidak ada dan ditolak (`.strict()`, BR-04). */
export const updateItemSchema = z
  .object({
    ...itemFields,
    code: itemCodeSchema,
  })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Minimal satu kolom harus diisi' });
export type UpdateItemInput = z.input<typeof updateItemSchema>;
export type UpdateItemData = z.output<typeof updateItemSchema>;

const booleanQuery = z.enum(['true', 'false', 'all']);

export const listItemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  kind: ItemKindSchema.optional(),
  locationId: z.coerce.number().int().positive().optional(),
  stockStatus: StockStatusSchema.optional(),
  isActive: booleanQuery.default('true'),
  sort: ItemSortSchema.default('name'),
});
export type ListItemsQuery = z.output<typeof listItemsQuerySchema>;

export const checkCodeQuerySchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(40),
  excludeId: z.coerce.number().int().positive().optional(),
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const qrQuerySchema = z.object({
  format: z.enum(['png', 'svg']).default('png'),
  download: z.enum(['1', 'true']).optional(),
});

/* ---------- Bentuk respons ---------- */

export interface CategoryDto {
  id: number;
  name: string;
  codePrefix: string;
  itemCount: number;
}

export interface UnitDto {
  id: number;
  name: string;
}

export interface ProjectDto {
  id: number;
  name: string;
  isActive: boolean;
}

export interface ItemListEntry {
  id: number;
  code: string;
  name: string;
  kind: ItemKind;
  isActive: boolean;
  photoUrl: string | null;
  minStock: string;
  totalStock: string;
  stockStatus: StockStatus;
  category: { id: number; name: string; codePrefix: string };
  unit: { id: number; name: string };
  defaultLocation: { id: number; code: string; name: string } | null;
}

export interface ItemStockByLocation {
  locationId: number;
  locationCode: string;
  locationName: string;
  quantity: string;
}

export interface ItemDetail extends ItemListEntry {
  description: string | null;
  price: string | null;
  supplier: string | null;
  condition: ItemCondition;
  createdAt: string;
  updatedAt: string;
  stocks: ItemStockByLocation[];
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface LocationNode {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  note: string | null;
  capacity: number | null;
  isActive: boolean;
  /** Jumlah jenis barang yang stoknya > 0 tepat di lokasi ini. */
  itemCount: number;
  children: LocationNode[];
}

export interface LocationContentEntry {
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: string;
}

export interface LocationDetail extends Omit<LocationNode, 'children'> {
  parent: { id: number; code: string; name: string } | null;
  children: { id: number; code: string; name: string; isActive: boolean }[];
  contents: LocationContentEntry[];
}
