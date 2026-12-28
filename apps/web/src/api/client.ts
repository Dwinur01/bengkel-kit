import type { ApiErrorPayload } from '@bengkelkit/shared';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessTokenGetter: () => string | null = () => null;
let onTokenRefreshed: (token: string) => void = () => {};
let onAuthFailure: () => void = () => {};
let refreshPromise: Promise<string | null> | null = null;

export function configureApiClient(handlers: {
  getAccessToken: () => string | null;
  onTokenRefreshed: (token: string) => void;
  onAuthFailure: () => void;
}) {
  accessTokenGetter = handlers.getAccessToken;
  onTokenRefreshed = handlers.onTokenRefreshed;
  onAuthFailure = handlers.onAuthFailure;
}

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          return null;
        }
        const json = (await res.json()) as { data: { accessToken: string } };
        onTokenRefreshed(json.data.accessToken);
        return json.data.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

async function sendRequest(path: string, options: RequestOptions): Promise<Response> {
  const { body, skipAuthRefresh = false, headers: customHeaders, ...rest } = options;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

  const makeHeaders = (token: string | null): HeadersInit => ({
    // Untuk FormData, browser menambahkan Content-Type beserta boundary-nya sendiri.
    ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  });
  const payload = body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body);

  let res = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: makeHeaders(accessTokenGetter()),
    body: payload,
  });

  if (res.status === 401 && !skipAuthRefresh) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await fetch(`${BASE_URL}${path}`, {
        ...rest,
        credentials: 'include',
        headers: makeHeaders(newToken),
        body: payload,
      });
    } else {
      onAuthFailure();
    }
  }

  if (!res.ok) {
    let errorPayload: ApiErrorPayload | null = null;
    try {
      errorPayload = (await res.json()) as ApiErrorPayload;
    } catch {
      // ignore non-JSON errors
    }
    throw new ApiClientError(
      res.status,
      errorPayload?.error?.code ?? 'INTERNAL',
      errorPayload?.error?.message ?? 'Terjadi kesalahan saat menghubungi server.',
      errorPayload?.error?.details,
    );
  }

  return res;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await sendRequest(path, options);
  const json = (await res.json()) as { data: T };
  return json.data;
}

/** Untuk endpoint berpaginasi: mengembalikan `{ data, meta }` utuh. */
export async function apiRequestPaged<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await sendRequest(path, options);
  return (await res.json()) as T;
}

/** Untuk berkas biner (mis. gambar QR) yang memerlukan header Authorization. */
export async function apiBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  const res = await sendRequest(path, options);
  return res.blob();
}
