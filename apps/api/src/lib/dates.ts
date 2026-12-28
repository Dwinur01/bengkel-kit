const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` dibaca sebagai awal hari WIB (UTC+7); nilai ber-offset dipakai apa adanya. */
export function parseRangeStart(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00+07:00`) : new Date(value);
}

/** Batas atas eksklusif: tanggal polos mencakup seluruh hari itu (WIB). */
export function parseRangeEndExclusive(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(new Date(`${value}T00:00:00+07:00`).getTime() + DAY_MS);
  }
  return new Date(new Date(value).getTime() + 1);
}

/** `2026-12-15 14:30` dalam WIB. */
export function formatWib(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}
