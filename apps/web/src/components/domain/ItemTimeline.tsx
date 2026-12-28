import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useItemHistory } from '../../api/transactions';
import { formatDateTimeWib } from '../../lib/datetime';
import { formatQuantity } from '../../lib/format';
import { Skeleton } from '../ui';
import { Pagination } from './Pagination';
import { TrxTypeBadge } from './TrxTypeBadge';

/** Riwayat per barang dengan saldo setelah tiap transaksi (DESIGN.md "Timeline"). */
export function ItemTimeline({ itemId, unit }: { itemId: number; unit: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useItemHistory(itemId, page);

  if (isLoading) return <Skeleton className="h-32 w-full" aria-label="Memuat riwayat barang" />;
  if (isError) return <p role="alert" className="py-4 text-sm text-danger">Riwayat barang gagal dimuat.</p>;
  if (!data || data.data.length === 0) {
    return <p className="py-6 text-center text-sm text-foreground-muted">Belum ada transaksi untuk barang ini.</p>;
  }

  return (
    <div className="space-y-4">
      <ol className="divide-y divide-outline">
        {data.data.map((h) => {
          const n = Number(h.delta);
          return (
            <li key={h.lineId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <TrxTypeBadge type={h.type} />
                  <Link to={`/riwayat?trx=${h.transactionId}`} className="font-mono text-xs underline">
                    {h.trxNo}
                  </Link>
                </div>
                <p className="text-xs text-foreground-muted">
                  {formatDateTimeWib(h.occurredAt)} · {h.actorName ?? '—'} ·{' '}
                  <span className="font-mono">{h.locationCode}</span>
                </p>
              </div>
              <div className="text-right text-sm">
                <p className={`font-mono font-semibold tabular-nums ${n > 0 ? 'text-success' : n < 0 ? 'text-danger' : ''}`}>
                  {n > 0 ? '+' : n < 0 ? '−' : ''}
                  {formatQuantity(Math.abs(n))} {unit}
                </p>
                <p className="text-xs text-foreground-muted">
                  Saldo <span className="font-mono tabular-nums">{formatQuantity(h.balanceAfter)}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <Pagination meta={data.meta} onPageChange={setPage} noun="entri" />
      <Link to={`/riwayat?itemId=${itemId}`} className="inline-block text-sm underline">
        Lihat riwayat lengkap
      </Link>
    </div>
  );
}
