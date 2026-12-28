import { describe, expect, it } from 'vitest';
import { itemQrPayload, locationQrPayload, qrFileName, renderQr } from './qr.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('payload QR (API.md bagian 9)', () => {
  it('memakai awalan ITM: dan LOC:', () => {
    expect(itemQrPayload('ELK-0012')).toBe('ITM:ELK-0012');
    expect(locationQrPayload('RAK-A/L2/K3')).toBe('LOC:RAK-A/L2/K3');
  });
});

describe('renderQr', () => {
  it('menghasilkan PNG yang valid', async () => {
    const qr = await renderQr(itemQrPayload('ELK-0012'), 'png');
    expect(qr.contentType).toBe('image/png');
    expect(Buffer.isBuffer(qr.body)).toBe(true);
    expect((qr.body as Buffer).subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  });

  it('menghasilkan SVG', async () => {
    const qr = await renderQr(locationQrPayload('RAK-A'), 'svg');
    expect(qr.contentType).toContain('image/svg+xml');
    expect(String(qr.body)).toContain('<svg');
  });

  it('isi berbeda menghasilkan gambar berbeda', async () => {
    const a = (await renderQr('ITM:A-0001', 'png')).body as Buffer;
    const b = (await renderQr('ITM:A-0002', 'png')).body as Buffer;
    expect(a.equals(b)).toBe(false);
  });
});

describe('qrFileName', () => {
  it('membersihkan karakter yang tidak aman, termasuk garis miring jalur lokasi', () => {
    expect(qrFileName('RAK-A/L2/K3', 'png')).toBe('QR-RAK-A_L2_K3.png');
    expect(qrFileName('ELK-0012', 'svg')).toBe('QR-ELK-0012.svg');
  });
});
