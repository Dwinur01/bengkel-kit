import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { ToastProvider } from './components/ui';
import { AuthProvider } from './hooks/AuthProvider';
import { ThemeProvider } from './hooks/ThemeProvider';

function renderApp(initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('BengkelKit Web Auth & Role Guard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('mengarahkan pengguna yang belum login ke halaman /login dan dapat login', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'No cookie' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: 'fake-jwt',
              user: {
                id: 1,
                name: 'Administrator',
                email: 'admin@bengkelkit.local',
                username: 'admin',
                role: 'ADMIN',
                isActive: true,
                avatarUrl: null,
                theme: 'light',
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    renderApp('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /masuk ke bengkelkit/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email atau username/i), 'admin@bengkelkit.local');
    await user.type(screen.getByLabelText(/^password$/i), 'Admin123!ChangeMe');
    await user.click(screen.getByRole('button', { name: /^masuk$/i }));

    await waitFor(() => {
      expect(screen.getByText(/selamat datang, administrator/i)).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalled();
  });

  it('menampilkan halaman 403 saat Anggota mengakses rute khusus Admin (/pengguna)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify({ data: { accessToken: 'fake-jwt' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            data: {
              id: 3,
              name: 'Siti Anggota',
              email: 'anggota@bengkelkit.local',
              username: 'anggota',
              role: 'ANGGOTA',
              isActive: true,
              avatarUrl: null,
              theme: 'system',
              lastLoginAt: null,
              createdAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    renderApp('/pengguna');

    await waitFor(() => {
      expect(screen.getByText(/403 — Akses Ditolak/i)).toBeInTheDocument();
    });
  });
});
