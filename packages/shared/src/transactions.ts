import { z } from 'zod';
import type { ItemDetail, LocationDetail, PaginationMeta, StockStatus } from './master-data.js';
import { quantitySchema } from './master-data.js';

/* ---------- Enum ---------- */

export const TrxTypeSchema = z.enum(['OPENING', 'IN', 'OUT', 'LOAN', 'RETURN', 'MOVE', 'ADJUST']);
export type TrxType = z.infer<typeof TrxTypeSchema>;

export const InSourceSchema = z.enum(['PEMBELIAN', 'KIRIMAN', 'PENGEMBALIAN_PROYEK', 'HIBAH', 'LAINNYA']);
export type InSource = z.infer<typeof InSourceSchema>;

export const PurposeSchema = z.enum(['PROYEK', 'PERBAIKAN', 'HARIAN', 'LAINNYA']);
export type Purpose = z.infer<typeof PurposeSchema>;

/** Selisih bertanda (koreksi): bukan nol, maksimal 3 desimal. */
export const signedQuantitySchema = z
  .union([z.number(), z.string()])
  .transform((v) => (typeof v === 'number' ? String(v) : v.trim()))
  .refine((v) => /^-?\d{1,9}(\.\d{1,3})?$/.test(v) && Number(v) !== 0, {
    message: 'Selisih harus berupa angka bukan nol dengan maksimal 3 desimal',
  });

/** Jumlah transaksi: harus > 0 (BR-10). */
export const positiveQuantitySchema = quantitySchema.refine((v) => Number(v) > 0, {
  message: 'Jumlah harus lebih dari 0',
});

const MAX_LINES = 100;

const occurredAtSchema = z
  .string()
  .datetime({ offset: true, message: 'Tanggal-jam tidak valid' })
  .optional();

const optionalNote = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

/* ---------- Barang masuk ---------- */

export const inLineSchema = z
  .object({
    itemId: z.number().int().positive(),
    locationId: z.number().int().positive(),
    quantity: positiveQuantitySchema,
    note: optionalNote(255),
  })
  .strict();

export const createInSchema = z
  .object({
    occurredAt: occurredAtSchema,
    source: InSourceSchema,
    referenceNo: optionalNote(60),
    note: optionalNote(500),
    lines: z.array(inLineSchema).min(1, 'Tambahkan minimal satu barang').max(MAX_LINES),
  })
  .strict();
export type CreateInInput = z.input<typeof createInSchema>;
export type CreateInData = z.output<typeof createInSchema>;

/* ---------- Barang keluar ---------- */

export const outLineSchema = z
  .object({
    itemId: z.number().int().positive(),
    locationId: z.number().int().positive(),
    quantity: positiveQuantitySchema,
    note: optionalNote(255),
  })
  .strict();

export const createOutSchema = z
  .object({
    occurredAt: occurredAtSchema,
    actorId: z.number().int().positive().nullable().optional(),
    purpose: PurposeSchema,
    projectId: z.number().int().positive().nullable().optional(),
    projectNote: optionalNote(200),
    note: optionalNote(500),
    lines: z.array(outLineSchema).min(1, 'Tambahkan minimal satu barang').max(MAX_LINES),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasProject = data.projectId != null;
    const hasNote = Boolean(data.projectNote && data.projectNote.trim());
    if (data.purpose === 'PROYEK' && !hasProject && !hasNote) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['projectId'],
        message: 'Pilih proyek atau isi keterangan proyek',
      });
    }
    if (data.purpose === 'LAINNYA' && !hasNote) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['projectNote'],
        message: 'Keterangan wajib diisi untuk keperluan Lainnya',
      });
    }
  });
export type CreateOutInput = z.input<typeof createOutSchema>;
export type CreateOutData = z.output<typeof createOutSchema>;

/* ---------- Pindah lokasi ---------- */

export const moveLineSchema = z
  .object({
    itemId: z.number().int().positive(),
    fromLocationId: z.number().int().positive(),
    toLocationId: z.number().int().positive(),
    quantity: positiveQuantitySchema,
    note: optionalNote(255),
  })
  .strict()
  .refine((l) => l.fromLocationId !== l.toLocationId, {
    path: ['toLocationId'],
    message: 'Lokasi tujuan harus berbeda dari lokasi asal',
  });

export const createMoveSchema = z
  .object({
    occurredAt: occurredAtSchema,
    note: optionalNote(500),
    lines: z.array(moveLineSchema).min(1, 'Tambahkan minimal satu barang').max(MAX_LINES),
  })
  .strict();
export type CreateMoveInput = z.input<typeof createMoveSchema>;
export type CreateMoveData = z.output<typeof createMoveSchema>;

/* ---------- Koreksi ---------- */

export const correctionLineSchema = z
  .object({
    itemId: z.number().int().positive(),
    locationId: z.number().int().positive(),
    delta: signedQuantitySchema,
  })
  .strict();

export const correctTransactionSchema = z
  .object({
    reason: z.string().trim().min(5, 'Alasan minimal 5 karakter').max(500),
    lines: z.array(correctionLineSchema).min(1, 'Isi minimal satu baris koreksi').max(MAX_LINES),
  })
  .strict();
export type CorrectTransactionInput = z.input<typeof correctTransactionSchema>;
export type CorrectTransactionData = z.output<typeof correctTransactionSchema>;

/* ---------- Riwayat ---------- */

const dateParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2}))?$/, 'Gunakan format YYYY-MM-DD');

export const listTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  from: dateParam.optional(),
  to: dateParam.optional(),
  type: TrxTypeSchema.optional(),
  itemId: z.coerce.number().int().positive().optional(),
  actorId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListTransactionsQuery = z.output<typeof listTransactionsQuerySchema>;

export const exportTransactionsQuerySchema = listTransactionsQuerySchema
  .omit({ page: true, pageSize: true })
  .extend({ format: z.enum(['csv', 'xlsx', 'pdf']).default('csv') });
export type ExportTransactionsQuery = z.output<typeof exportTransactionsQuerySchema>;

export const itemHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const scanQuerySchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(80),
});

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

/* ---------- Bentuk respons ---------- */

export interface TransactionLineDto {
  id: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  locationId: number;
  locationCode: string;
  locationName: string;
  delta: string;
  balanceAfter: string;
  note: string | null;
}

export interface TransactionListEntry {
  id: number;
  trxNo: string;
  type: TrxType;
  occurredAt: string;
  createdAt: string;
  createdBy: { id: number; name: string };
  actor: { id: number; name: string } | null;
  purpose: Purpose | null;
  projectName: string | null;
  projectNote: string | null;
  source: InSource | null;
  referenceNo: string | null;
  note: string | null;
  reason: string | null;
  correctsId: number | null;
  correctedByCount: number;
  lines: TransactionLineDto[];
}

export interface TransactionDetail extends TransactionListEntry {
  corrects: { id: number; trxNo: string } | null;
  correctedBy: { id: number; trxNo: string; reason: string | null; occurredAt: string }[];
}

export interface StockWarning {
  code: 'BELOW_MIN_STOCK' | 'OUT_OF_STOCK';
  itemId: number;
  message: string;
}

export interface TransactionResult {
  id: number;
  trxNo: string;
  type: TrxType;
  occurredAt: string;
  lines: { itemId: number; locationId: number; delta: string; balanceAfter: string }[];
  warnings: StockWarning[];
}

export interface ItemHistoryEntry {
  lineId: number;
  transactionId: number;
  trxNo: string;
  type: TrxType;
  occurredAt: string;
  locationCode: string;
  delta: string;
  balanceAfter: string;
  actorName: string | null;
  purpose: Purpose | null;
  reason: string | null;
}

export interface PaginatedItemHistory {
  data: ItemHistoryEntry[];
  meta: PaginationMeta;
}

export type ScanAction = 'OUT' | 'IN' | 'MOVE' | 'DETAIL';

export type ScanResult =
  | { type: 'ITEM'; item: ItemDetail; allowedActions: ScanAction[] }
  | { type: 'LOCATION'; location: LocationDetail; allowedActions: [] };

export interface UserOption {
  id: number;
  name: string;
  role: 'ADMIN' | 'PETUGAS' | 'ANGGOTA';
}

export type { StockStatus };
