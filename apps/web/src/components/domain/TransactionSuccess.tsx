import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { TransactionResult } from '@bengkelkit/shared';
import { Button, Card } from '../ui';

/** Keadaan sukses (DESIGN.md): konfirmasi + langkah berikutnya ("Catat lagi", "Lihat di riwayat"). */
export function TransactionSuccess({
  result,
  title,
  againLabel,
  onAgain,
}: {
  result: TransactionResult;
  title: string;
  againLabel: string;
  onAgain: () => void;
}) {
  return (
    <Card className="mx-auto max-w-xl space-y-4 p-6 text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden="true" />
      <div>
        <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Nomor transaksi <span className="font-mono font-semibold text-foreground">{result.trxNo}</span>
        </p>
      </div>

      {result.warnings.length > 0 && (
        <ul role="alert" className="space-y-2 rounded-lg border border-warning p-3 text-left text-sm text-foreground">
          {result.warnings.map((w) => (
            <li key={`${w.code}-${w.itemId}`} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              {w.message}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button onClick={onAgain}>{againLabel}</Button>
        <Link to={`/riwayat?trx=${result.id}`}>
          <Button variant="secondary" className="w-full sm:w-auto">
            Lihat di riwayat
          </Button>
        </Link>
      </div>
    </Card>
  );
}
