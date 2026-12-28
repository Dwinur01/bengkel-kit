import { lazy, Suspense } from 'react';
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
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ItemFormPage } from './pages/ItemFormPage';
import { ItemsPage } from './pages/ItemsPage';
import { HistoryPage } from './pages/HistoryPage';
import { MovePage } from './pages/MovePage';
import { StockInPage } from './pages/StockInPage';
import { StockOutPage } from './pages/StockOutPage';
import { LocationsPage } from './pages/LocationsPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Halaman Scan memuat pustaka pembaca QR; dimuat hanya saat dibuka agar halaman lain tetap ringan.
const ScanPage = lazy(() => import('./pages/ScanPage').then((m) => ({ default: m.ScanPage })));

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {import.meta.env.DEV && <Route path="/_komponen" element={<ComponentsShowcasePage />} />}

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/barang" element={<ItemsPage />} />
          <Route path="/barang/:id" element={<ItemDetailPage />} />
          <Route path="/keluar" element={<StockOutPage />} />
          <Route path="/peminjaman" element={<ComingSoonPage title="Peminjaman" phase="Fase 3" />} />
          <Route path="/lokasi" element={<LocationsPage />} />
          <Route path="/riwayat" element={<HistoryPage />} />
          <Route
            path="/scan"
            element={
              <Suspense fallback={<div className="p-6 text-sm text-foreground-muted">Memuat pemindai…</div>}>
                <ScanPage />
              </Suspense>
            }
          />
          <Route path="/notifikasi" element={<ComingSoonPage title="Notifikasi" phase="Fase 3" />} />
          <Route path="/profil" element={<ComingSoonPage title="Profil" phase="Fase 4" />} />
          <Route path="/menu" element={<MenuPage />} />

          {/* Rute Admin & Petugas */}
          <Route element={<RoleRoute allowedRoles={['ADMIN', 'PETUGAS']} />}>
            <Route path="/barang/baru" element={<ItemFormPage />} />
            <Route path="/barang/:id/edit" element={<ItemFormPage />} />
            <Route path="/masuk" element={<StockInPage />} />
            <Route path="/pindah" element={<MovePage />} />
            <Route path="/opname" element={<ComingSoonPage title="Stock Opname" phase="Fase 4" />} />
            <Route path="/laporan" element={<ComingSoonPage title="Laporan" phase="Fase 4" />} />
          </Route>

          {/* Rute Khusus Admin */}
          <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
            <Route path="/pengguna" element={<ComingSoonPage title="Pengguna" phase="Fase 4" />} />
            <Route path="/pengaturan" element={<SettingsPage />} />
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
