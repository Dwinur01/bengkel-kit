const quantityFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 2,
});

/** `"50.000"` → `50`, `"2.125"` → `2,125` (format Indonesia). */
export function formatQuantity(value: string | number): string {
  return quantityFormatter.format(Number(value));
}

export function formatCurrency(value: string | number): string {
  return currencyFormatter.format(Number(value));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(iso));
}
