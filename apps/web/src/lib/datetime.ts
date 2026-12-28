const wib = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hourCycle: 'h23', ...opts });

/** `15 Des 2026, 14.30` dalam WIB (BR-09). */
export function formatDateTimeWib(iso: string): string {
  return wib({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/** Nilai awal `<input type="datetime-local">` dari waktu perangkat. */
export function toLocalInputValue(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localInputToIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export const PURPOSE_LABEL = {
  PROYEK: 'Proyek/Pekerjaan',
  PERBAIKAN: 'Perbaikan',
  HARIAN: 'Pemakaian harian',
  LAINNYA: 'Lainnya',
} as const;

export const SOURCE_LABEL = {
  PEMBELIAN: 'Pembelian',
  KIRIMAN: 'Kiriman',
  PENGEMBALIAN_PROYEK: 'Pengembalian dari proyek',
  HIBAH: 'Hibah',
  LAINNYA: 'Lainnya',
} as const;
