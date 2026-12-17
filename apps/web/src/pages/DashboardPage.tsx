import { ROLE_LABELS } from '../components/layout/navigation';
import { Card, CardContent, CardHeader, CardTitle, StatusBadge } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">
            Selamat datang, {user?.name ?? 'Pengguna'}
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Anda masuk sebagai <span className="font-semibold text-foreground">{user ? ROLE_LABELS[user.role] : '-'}</span>.
          </p>
        </div>
        <StatusBadge status="AMAN" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan Stok</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">—</p>
            <p className="mt-1 text-xs text-foreground-muted">
              Data master barang akan tersedia pada Fase 1 &amp; 3.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Aktivitas Transaksi</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">—</p>
            <p className="mt-1 text-xs text-foreground-muted">
              Pencatatan keluar-masuk akan tersedia pada Fase 2.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Peminjaman Alat</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">—</p>
            <p className="mt-1 text-xs text-foreground-muted">
              Pelacakan pinjaman akan tersedia pada Fase 3.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
