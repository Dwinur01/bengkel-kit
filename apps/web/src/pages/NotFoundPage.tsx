import { FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon={<FileQuestion className="h-6 w-6" />}
          title="404 — Halaman Tidak Ditemukan"
          description="Alamat yang Anda tuju tidak tersedia atau telah dipindahkan."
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
