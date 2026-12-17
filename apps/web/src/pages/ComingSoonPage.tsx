import { Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, EmptyState } from '../components/ui';

export function ComingSoonPage({ title, phase = 'fase berikutnya' }: { title: string; phase?: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">{title}</h1>
        <p className="mt-1 text-sm text-foreground-muted">Halaman ini sedang dalam pengembangan.</p>
      </div>

      <EmptyState
        icon={<Construction className="h-6 w-6" />}
        title={`Fitur ${title} segera hadir`}
        description={`Modul ${title} dijadwalkan pada ${phase} sesuai peta jalan BengkelKit.`}
        action={
          <Link to="/">
            <Button variant="secondary">Kembali ke Dashboard</Button>
          </Link>
        }
      />
    </div>
  );
}
