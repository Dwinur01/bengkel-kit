import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('foto barang', () => {
  let tmpRoot: string;
  let mod: typeof import('./uploads.js');

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bk-uploads-'));
    process.env.UPLOAD_DIR = tmpRoot;
    mod = await import('./uploads.js');
  });

  afterAll(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  async function makeImage(format: 'png' | 'jpeg' | 'webp', width = 200, height = 100) {
    return sharp({ create: { width, height, channels: 3, background: '#ea580c' } })
      [format]()
      .toBuffer();
  }

  it.each(['png', 'jpeg', 'webp'] as const)('menerima %s dan mengubahnya menjadi WebP', async (fmt) => {
    const out = await mod.processItemPhoto(await makeImage(fmt));
    expect((await sharp(out).metadata()).format).toBe('webp');
  });

  it('memperkecil gambar besar hingga maksimal 1280 px tanpa memperbesar yang kecil', async () => {
    const big = await mod.processItemPhoto(await makeImage('png', 3000, 2000));
    const bigMeta = await sharp(big).metadata();
    expect(Math.max(bigMeta.width ?? 0, bigMeta.height ?? 0)).toBe(1280);

    const small = await mod.processItemPhoto(await makeImage('png', 200, 100));
    const smallMeta = await sharp(small).metadata();
    expect(smallMeta.width).toBe(200);
  });

  it('menolak berkas palsu yang hanya berekstensi gambar', async () => {
    await expect(mod.processItemPhoto(Buffer.from('ini teks biasa, bukan gambar'))).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 422,
    });
  });

  it('menolak SVG (bisa memuat skrip)', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>',
    );
    await expect(mod.processItemPhoto(svg)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('menyimpan dengan nama acak dari server di bawah /uploads/items', async () => {
    const processed = await mod.processItemPhoto(await makeImage('png'));
    const url = await mod.saveItemPhoto(processed);
    expect(url).toMatch(/^\/uploads\/items\/[0-9a-f-]{36}\.webp$/);
    const stat = await fs.stat(path.join(tmpRoot, 'items', path.basename(url)));
    expect(stat.size).toBeGreaterThan(0);

    const other = await mod.saveItemPhoto(processed);
    expect(other).not.toBe(url);
  });

  it('menghapus berkas lama, tetapi tidak menyentuh jalur di luar folder foto', async () => {
    const processed = await mod.processItemPhoto(await makeImage('png'));
    const url = await mod.saveItemPhoto(processed);
    await mod.removeItemPhoto(url);
    await expect(fs.stat(path.join(tmpRoot, 'items', path.basename(url)))).rejects.toThrow();

    const sentinel = path.join(tmpRoot, 'jangan-dihapus.txt');
    await fs.writeFile(sentinel, 'aman');
    await mod.removeItemPhoto('/uploads/items/../jangan-dihapus.txt');
    await mod.removeItemPhoto('/uploads/items/..%2Fjangan-dihapus.txt');
    await mod.removeItemPhoto(null);
    expect(await fs.readFile(sentinel, 'utf8')).toBe('aman');
  });
});
