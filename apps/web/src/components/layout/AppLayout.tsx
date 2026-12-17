import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  History,
  Home,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Package,
  QrCode,
  Search,
  Sun,
  User,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { NAV_ITEMS, ROLE_LABELS } from './navigation';

export function AppLayout({ children }: { children?: ReactNode }) {
  const { user, logout, updateThemePreference } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : false,
  );

  const cycleTheme = () => {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    void updateThemePreference(next);
  };

  const themeIcon =
    theme === 'dark' ? (
      <Moon className="h-5 w-5" />
    ) : theme === 'light' ? (
      <Sun className="h-5 w-5" />
    ) : (
      <Monitor className="h-5 w-5" />
    );

  const themeLabel =
    theme === 'dark'
      ? 'Tema gelap (klik untuk ganti)'
      : theme === 'light'
        ? 'Tema terang (klik untuk ganti)'
        : 'Tema ikuti sistem (klik untuk ganti)';

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar Desktop (>=1024px) dan Tablet Ikon (640-1023px) */}
      <aside
        aria-label="Navigasi utama"
        className={`hidden sm:flex flex-col border-r border-outline bg-surface transition-all duration-150 ${
          collapsed ? 'w-16' : 'w-16 lg:w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-outline px-3">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </span>
            {!collapsed && <span className="hidden lg:inline text-lg">BengkelKit</span>}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="hidden lg:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-foreground-muted hover:bg-surface-variant hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={item.label}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isActive
                      ? 'bg-primary-soft text-primary font-semibold'
                      : 'text-foreground-muted hover:bg-surface-variant hover:text-foreground'
                  } ${collapsed ? 'justify-center' : 'justify-center lg:justify-start'}`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="hidden lg:inline truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Bar Atas */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-outline bg-surface px-4">
          <div className="flex items-center gap-2 sm:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold">BengkelKit</span>
          </div>

          {/* Pencarian Global (tampilan Fase 0) */}
          <div className="hidden sm:flex flex-1 max-w-md items-center relative">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-foreground-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Cari barang, kode, atau lokasi..."
              aria-label="Pencarian global"
              className="min-h-[40px] w-full rounded-md border border-outline bg-surface-variant pl-9 pr-3 text-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Aksi Bar Atas */}
          <div className="flex items-center gap-1">
            <Link
              to="/scan"
              aria-label="Scan QR"
              className="hidden sm:inline-flex min-h-[44px] items-center gap-2 rounded-md border border-outline-strong bg-surface px-3 text-sm font-semibold text-foreground hover:bg-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Scan QR</span>
            </Link>

            <Link
              to="/notifikasi"
              aria-label="Notifikasi"
              className="relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-foreground-muted hover:bg-surface-variant hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-foreground-muted hover:bg-surface-variant hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {themeIcon}
            </button>

            {/* Menu Profil */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label="Menu profil"
                className="flex min-h-[44px] items-center gap-2 rounded-md px-2 text-left hover:bg-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary font-semibold text-sm">
                  {user?.name.charAt(0).toUpperCase() ?? 'U'}
                </span>
                <span className="hidden md:flex flex-col">
                  <span className="text-sm font-semibold leading-tight text-foreground">
                    {user?.name}
                  </span>
                  <span className="text-xs text-foreground-muted">
                    {user ? ROLE_LABELS[user.role] : ''}
                  </span>
                </span>
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 w-48 rounded-xl border border-outline bg-surface p-1 shadow-lg"
                >
                  <Link
                    to="/profil"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex min-h-[44px] items-center gap-2 rounded-md px-3 text-sm text-foreground hover:bg-surface-variant"
                  >
                    <User className="h-4 w-4" aria-hidden="true" />
                    <span>Profil Saya</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-3 text-sm text-danger hover:bg-danger-soft"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Konten Halaman */}
        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-6">{children ?? <Outlet />}</main>
      </div>

      {/* Bottom Nav Mobile (<640px) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-outline bg-surface sm:hidden"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-xs ${
              isActive ? 'font-semibold text-primary' : 'text-foreground-muted'
            }`
          }
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>Beranda</span>
        </NavLink>

        <NavLink
          to="/barang"
          className={({ isActive }) =>
            `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-xs ${
              isActive ? 'font-semibold text-primary' : 'text-foreground-muted'
            }`
          }
        >
          <Package className="h-5 w-5" aria-hidden="true" />
          <span>Barang</span>
        </NavLink>

        <div className="flex items-center justify-center">
          <Link
            to="/scan"
            aria-label="Scan QR"
            className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <QrCode className="h-6 w-6" aria-hidden="true" />
          </Link>
        </div>

        <NavLink
          to="/riwayat"
          className={({ isActive }) =>
            `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-xs ${
              isActive ? 'font-semibold text-primary' : 'text-foreground-muted'
            }`
          }
        >
          <History className="h-5 w-5" aria-hidden="true" />
          <span>Riwayat</span>
        </NavLink>

        <NavLink
          to="/menu"
          className={({ isActive }) =>
            `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-xs ${
              isActive ? 'font-semibold text-primary' : 'text-foreground-muted'
            }`
          }
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>Menu</span>
        </NavLink>
      </nav>
    </div>
  );
}
