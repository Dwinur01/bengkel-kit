/* eslint-disable react-refresh/only-export-components -- berkas bantu uji, bukan modul aplikasi */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AppRoutes } from '../App';
import { ToastProvider } from '../components/ui';
import { AuthProvider } from '../hooks/AuthProvider';
import { ThemeProvider } from '../hooks/ThemeProvider';

export type Role = 'ADMIN' | 'PETUGAS' | 'ANGGOTA';
export type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const makeUser = (role: Role) => ({
  id: 1,
  name: 'Pengguna Uji',
  email: 'uji@bengkelkit.local',
  username: 'uji',
  role,
  isActive: true,
  avatarUrl: null,
  theme: 'light',
  lastLoginAt: null,
  createdAt: new Date().toISOString(),
});

export const listItem = {
  id: 5,
  code: 'ALT-0003',
  name: 'Bor Tangan',
  kind: 'TOOL',
  isActive: true,
  photoUrl: null,
  minStock: '0.000',
  totalStock: '1.000',
  stockStatus: 'AMAN',
  category: { id: 2, name: 'Alat Tangan', codePrefix: 'ALT' },
  unit: { id: 1, name: 'pcs' },
  defaultLocation: { id: 3, code: 'RAK-C/L1', name: 'Lantai 1' },
};

export const itemDetail = {
  ...listItem,
  description: 'Bor listrik 500W',
  price: null,
  supplier: null,
  condition: 'BAIK',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  stocks: [{ locationId: 3, locationCode: 'RAK-C/L1', locationName: 'Lantai 1', quantity: '1.000' }],
};

export const page = (data: unknown[], total = data.length) => ({
  data,
  meta: { page: 1, pageSize: 20, total, totalPages: 1 },
});

/** Memasang `fetch` palsu: sesi login sebagai `role`, ditambah penangan per endpoint. */
export function installApi(role: Role, handlers: Record<string, Handler> = {}) {
  const calls: URL[] = [];
  const defaults: Record<string, Handler> = {
    '/categories': () => jsonResponse({ data: [{ id: 2, name: 'Alat Tangan', codePrefix: 'ALT', itemCount: 1 }] }),
    '/units': () => jsonResponse({ data: [{ id: 1, name: 'pcs' }] }),
    '/projects': () => jsonResponse({ data: [] }),
    '/locations?flat=true': () =>
      jsonResponse({
        data: [{ id: 3, code: 'RAK-C/L1', name: 'Lantai 1', parentId: null, note: null, capacity: null, isActive: true, itemCount: 1, children: [] }],
      }),
    '/items': () => jsonResponse(page([listItem])),
    '/users': () => jsonResponse({ data: [{ id: 1, name: 'Pengguna Uji', role }] }),
  };
  const all = { ...defaults, ...handlers };

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost');
    calls.push(url);
    const path = url.pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/refresh') {
      return jsonResponse({ data: { accessToken: 'fake-jwt', user: makeUser(role) } });
    }
    if (path === '/auth/me') return jsonResponse({ data: makeUser(role) });
    const handler = all[path + url.search] ?? all[path];
    if (handler) return handler(url, init);
    return jsonResponse({ error: { code: 'NOT_FOUND', message: `Tidak ada penangan untuk ${path}` } }, 404);
  });
  return calls;
}

function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="url">{`${loc.pathname}${loc.search}`}</output>;
}

export function renderApp(initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              <AppRoutes />
              <LocationProbe />
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

