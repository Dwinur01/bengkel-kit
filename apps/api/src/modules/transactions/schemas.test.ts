import {
  correctTransactionSchema,
  createInSchema,
  createMoveSchema,
  createOutSchema,
  exportTransactionsQuerySchema,
  listTransactionsQuerySchema,
} from '@bengkelkit/shared';
import { describe, expect, it } from 'vitest';

const line = { itemId: 1, locationId: 3, quantity: '24' };

describe('createInSchema', () => {
  const base = { source: 'PEMBELIAN', lines: [line] };

  it('menerima transaksi multi-baris dan mengubah jumlah angka menjadi string', () => {
    const parsed = createInSchema.parse({ ...base, lines: [{ ...line, quantity: 120.5 }, line] });
    expect(parsed.lines[0]!.quantity).toBe('120.5');
    expect(parsed.lines).toHaveLength(2);
  });

  it('menolak jumlah nol, negatif, dan lebih dari 3 desimal (BR-10)', () => {
    for (const quantity of [0, '0', -1, '1.2345', 'abc']) {
      expect(createInSchema.safeParse({ ...base, lines: [{ ...line, quantity }] }).success).toBe(false);
    }
  });

  it('wajib punya sumber dan minimal satu baris', () => {
    expect(createInSchema.safeParse({ lines: [line] }).success).toBe(false);
    expect(createInSchema.safeParse({ source: 'HIBAH', lines: [] }).success).toBe(false);
    expect(createInSchema.safeParse({ source: 'TIDAK-ADA', lines: [line] }).success).toBe(false);
  });

  it('menolak field tak dikenal dan tanggal-jam tidak valid', () => {
    expect(createInSchema.safeParse({ ...base, actorId: 5 }).success).toBe(false);
    expect(createInSchema.safeParse({ ...base, occurredAt: 'kemarin' }).success).toBe(false);
    expect(createInSchema.safeParse({ ...base, occurredAt: '2026-12-15T07:30:00Z' }).success).toBe(true);
  });
});

describe('createOutSchema (OUT-01)', () => {
  it('keperluan PROYEK mewajibkan proyek atau keterangan proyek', () => {
    expect(createOutSchema.safeParse({ purpose: 'PROYEK', lines: [line] }).success).toBe(false);
    expect(createOutSchema.safeParse({ purpose: 'PROYEK', projectId: 2, lines: [line] }).success).toBe(true);
    expect(
      createOutSchema.safeParse({ purpose: 'PROYEK', projectNote: 'Rak etalase klien B', lines: [line] }).success,
    ).toBe(true);
  });

  it('keperluan LAINNYA mewajibkan keterangan', () => {
    expect(createOutSchema.safeParse({ purpose: 'LAINNYA', lines: [line] }).success).toBe(false);
    expect(createOutSchema.safeParse({ purpose: 'LAINNYA', projectNote: '  ', lines: [line] }).success).toBe(false);
    expect(createOutSchema.safeParse({ purpose: 'LAINNYA', projectNote: 'Acara kantor', lines: [line] }).success).toBe(
      true,
    );
  });

  it('keperluan harian dan perbaikan tidak wajib keterangan', () => {
    expect(createOutSchema.safeParse({ purpose: 'HARIAN', lines: [line] }).success).toBe(true);
    expect(createOutSchema.safeParse({ purpose: 'PERBAIKAN', lines: [line] }).success).toBe(true);
  });

  it('keperluan wajib diisi', () => {
    expect(createOutSchema.safeParse({ lines: [line] }).success).toBe(false);
  });
});

describe('createMoveSchema', () => {
  it('lokasi tujuan harus berbeda dari asal', () => {
    const move = { itemId: 1, fromLocationId: 3, toLocationId: 3, quantity: '5' };
    expect(createMoveSchema.safeParse({ lines: [move] }).success).toBe(false);
    expect(createMoveSchema.safeParse({ lines: [{ ...move, toLocationId: 4 }] }).success).toBe(true);
  });
});

describe('correctTransactionSchema (BR-02)', () => {
  const base = { reason: 'Salah input jumlah, seharusnya 20 bukan 24', lines: [{ itemId: 1, locationId: 3, delta: '4' }] };

  it('alasan wajib dan minimal 5 karakter', () => {
    expect(correctTransactionSchema.safeParse(base).success).toBe(true);
    expect(correctTransactionSchema.safeParse({ ...base, reason: '' }).success).toBe(false);
    expect(correctTransactionSchema.safeParse({ ...base, reason: 'oops' }).success).toBe(false);
    expect(correctTransactionSchema.safeParse({ lines: base.lines }).success).toBe(false);
  });

  it('selisih boleh negatif tetapi tidak boleh nol', () => {
    const withDelta = (delta: unknown) =>
      correctTransactionSchema.safeParse({ ...base, lines: [{ itemId: 1, locationId: 3, delta }] }).success;
    expect(withDelta('-4')).toBe(true);
    expect(withDelta(-2.5)).toBe(true);
    expect(withDelta(0)).toBe(false);
    expect(withDelta('0.000')).toBe(false);
    expect(withDelta('1.2345')).toBe(false);
  });
});

describe('query riwayat', () => {
  it('memberi nilai bawaan dan membatasi pageSize', () => {
    expect(listTransactionsQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(listTransactionsQuerySchema.safeParse({ pageSize: 500 }).success).toBe(false);
  });

  it('memvalidasi jenis dan tanggal', () => {
    expect(listTransactionsQuerySchema.safeParse({ type: 'OUT', from: '2026-12-01', to: '2026-12-31' }).success).toBe(true);
    expect(listTransactionsQuerySchema.safeParse({ type: 'HAPUS' }).success).toBe(false);
    expect(listTransactionsQuerySchema.safeParse({ from: '01/12/2026' }).success).toBe(false);
  });

  it('format ekspor bawaan csv', () => {
    expect(exportTransactionsQuerySchema.parse({}).format).toBe('csv');
    expect(exportTransactionsQuerySchema.safeParse({ format: 'docx' }).success).toBe(false);
  });
});
