import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute, RoleRoute } from './components/layout/RouteGuards';
import { ToastProvider } from './components/ui';
import { AuthProvider } from './hooks/AuthProvider';
import { ThemeProvider } from './hooks/ThemeProvider';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { ComponentsShowcasePage } from './pages/ComponentsShowcasePage';
import { DashboardPage } from './pages/DashboardPage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {import.meta.env.DEV && <Route path="/_komponen" element={<ComponentsShowcasePage />} />}

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/barang" element={<ComingSoonPage title="Barang" phase="Fase 1" />} />
          <Route path="/keluar" element={<ComingSoonPage title="Barang Keluar" phase="Fase 2" />} />
          <Route path="/peminjaman" element={<ComingSoonPage title="Peminjaman" phase="Fase 3" />} />
          <Route path="/lokasi" element={<ComingSoonPage title="Lokasi" phase="Fase 1" />} />
          <Route path="/riwayat" element={<ComingSoonPage title="Riwayat" phase="Fase 2" />} />
          <Route path="/scan" element={<ComingSoonPage title="Scan QR" phase="Fase 2" />} />
          <Route path="/notifikasi" element={<ComingSoonPage title="Notifikasi" phase="Fase 3" />} />
          <Route path="/profil" element={<ComingSoonPage title="Profil" phase="Fase 4" />} />
          <Route path="/menu" element={<MenuPage />} />

          {/* Rute Admin & Petugas */}
          <Route element={<RoleRoute allowedRoles={['ADMIN', 'PETUGAS']} />}>
            <Route path="/masuk" element={<ComingSoonPage title="Barang Masuk" phase="Fase 2" />} />
            <Route path="/opname" element={<ComingSoonPage title="Stock Opname" phase="Fase 4" />} />
            <Route path="/laporan" element={<ComingSoonPage title="Laporan" phase="Fase 4" />} />
          </Route>

          {/* Rute Khusus Admin */}
          <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
            <Route path="/pengguna" element={<ComingSoonPage title="Pengguna" phase="Fase 4" />} />
            <Route path="/pengaturan" element={<ComingSoonPage title="Pengaturan" phase="Fase 4" />} />
          </Route>

          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
