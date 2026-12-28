import QRCode from 'qrcode';

export type QrFormat = 'png' | 'svg';

export interface QrResult {
  contentType: string;
  body: Buffer | string;
}

export async function renderQr(text: string, format: QrFormat): Promise<QrResult> {
  if (format === 'svg') {
    const svg = await QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
    return { contentType: 'image/svg+xml; charset=utf-8', body: svg };
  }
  const png = await QRCode.toBuffer(text, {
    type: 'png',
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
  return { contentType: 'image/png', body: png };
}

/** Nama berkas aman untuk header `Content-Disposition`. */
export function qrFileName(code: string, format: QrFormat): string {
  const safe = code.replace(/[^A-Za-z0-9_-]+/g, '_');
  return `QR-${safe}.${format}`;
}

/** Isi QR yang dibaca fitur scan (API.md bagian 9): `ITM:<kode>` dan `LOC:<kode jalur>`. */
export const itemQrPayload = (code: string) => `ITM:${code}`;
export const locationQrPayload = (code: string) => `LOC:${code}`;
