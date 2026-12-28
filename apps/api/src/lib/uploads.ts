import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env } from './env.js';
import { AppError } from './errors.js';

export const UPLOADS_URL_PREFIX = '/uploads';
const ITEM_PHOTO_SUBDIR = 'items';
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const SAVED_NAME_PATTERN = /^[0-9a-f-]{36}\.webp$/;

export function getUploadRoot(): string {
  return path.resolve(process.cwd(), env.UPLOAD_DIR);
}

function itemPhotoDir(): string {
  return path.join(getUploadRoot(), ITEM_PHOTO_SUBDIR);
}

/**
 * Memvalidasi isi berkas (bukan hanya ekstensi/MIME), lalu mengubah ukuran dan
 * mengompresnya ke WebP maksimal 1280 px.
 */
export async function processItemPhoto(buffer: Buffer): Promise<Buffer> {
  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 50_000_000 });
    const meta = await image.metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
      throw new Error('format tidak didukung');
    }
    return await image
      .rotate()
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw AppError.validation('Berkas bukan gambar jpg, png, atau webp yang valid.');
  }
}

/** Menyimpan foto dengan nama acak dari server; mengembalikan URL relatif. */
export async function saveItemPhoto(processed: Buffer): Promise<string> {
  const dir = itemPhotoDir();
  await fs.mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.webp`;
  await fs.writeFile(path.join(dir, name), processed);
  return `${UPLOADS_URL_PREFIX}/${ITEM_PHOTO_SUBDIR}/${name}`;
}

/** Menghapus berkas lama. Hanya menyentuh nama berformat milik kita di folder foto barang. */
export async function removeItemPhoto(url: string | null | undefined): Promise<void> {
  if (!url) return;
  const prefix = `${UPLOADS_URL_PREFIX}/${ITEM_PHOTO_SUBDIR}/`;
  if (!url.startsWith(prefix)) return;
  const name = path.basename(url);
  if (!SAVED_NAME_PATTERN.test(name)) return;
  await fs.rm(path.join(itemPhotoDir(), name), { force: true });
}
