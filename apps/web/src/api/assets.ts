const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

/** Mengubah URL relatif berkas unggahan (`/uploads/...`) menjadi URL lengkap ke server API. */
export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  try {
    return new URL(path, new URL(BASE_URL, window.location.origin).origin).toString();
  } catch {
    return path;
  }
}
