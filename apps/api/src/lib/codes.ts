/** Kode barang otomatis: `PREFIKS-NNNN` (DATABASE.md 4.5). */
export function formatItemCode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

export const MAX_LOCATION_CODE_LENGTH = 40;

/** Jalur penuh lokasi: kode induk + `/` + segmen (mis. `RAK-A/L2/K3`). */
export function buildLocationCode(parentCode: string | null | undefined, segment: string): string {
  return parentCode ? `${parentCode}/${segment}` : segment;
}
