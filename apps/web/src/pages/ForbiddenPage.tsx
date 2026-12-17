import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, EmptyState } from '../components/ui';

export function ForbiddenPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-danger" />}
          title="403 — Akses Ditolak"
          description="Peran akun Anda tidak memiliki izin untuk membuka halaman ini."
          action={
            <Link to="/">
              <Button>Kembali ke Dashboard</Button>
            </Link>
          }
        />
      </div>
    </div>
  );
}
