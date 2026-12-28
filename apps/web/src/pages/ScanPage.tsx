import { AlertCircle, ScanLine } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ScanAction, ScanResult } from '@bengkelkit/shared';
import { ApiClientError } from '../api/client';
import { resolveScanCode } from '../api/scan';
import { ItemPhoto } from '../components/domain/ItemPhoto';
import { QrScanner } from '../components/domain/QrScanner';
import { Button, Card, Input, StatusBadge } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatQuantity } from '../lib/format';

const REPEAT_WINDOW_MS = 2500;
const MAX_RECENT = 5;

const ACTION_CONFIG: Record<ScanAction, { label: string; to: (id: number) => string; primary?: boolean }> = {
  OUT: { label: 'Catat Keluar', to: (id) => `/keluar?itemId=${id}`, primary: true },
  IN: { label: 'Catat Masuk', to: (id) => `/masuk?itemId=${id}` },
  MOVE: { label: 'Pindah Lokasi', to: (id) => `/pindah?itemId=${id}` },
  DETAIL: { label: 'Detail', to: (id) => `/barang/${id}` },
};

export function ScanPage() {
  const { user } = useAuth();
  const canWrite = user?.role === 'ADMIN' || user?.role === 'PETUGAS';
  const [result, setResult] = useState<ScanResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [manual, setManual] = useState('');
  const [recent, setRecent] = useState<{ code: string; label: string }[]>([]);
  const last = useRef({ code: '', at: 0 });

  const lookup = useCallback(async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await resolveScanCode(trimmed);
      navigator.vibrate?.(60);
      setResult(res);
      const label = res.type === 'ITEM' ? res.item.name : res.location.name;
      setRecent((prev) => [{ code: trimmed, label }, ...prev.filter((r) => r.code !== trimmed)].slice(0, MAX_RECENT));
    } catch (err) {
      setResult(null);
      setMessage(
        err instanceof ApiClientError && err.status === 404
          ? `Kode "${trimmed}" tidak dikenal.`
          : err instanceof ApiClientError
            ? err.message
            : 'Gagal mencari kode. Coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDetect = useCallback(
    (text: string) => {
      const now = Date.now();
      if (text === last.current.code && now - last.current.at < REPEAT_WINDOW_MS) return;
      last.current = { code: text, at: now };
      void lookup(text);
    },
    [lookup],
  );

  const scanning = result === null && !loading;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground sm:text-[28px]">Scan QR</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Arahkan kamera ke label QR barang atau lokasi, atau ketik kodenya.
        </p>
      </div>

      <QrScanner active={scanning} onDetect={handleDetect} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookup(manual);
        }}
        className="flex items-end gap-2"
      >
        <div className="flex-1">
          <Input
            label="Masukkan kode manual"
            placeholder="Mis. ELK-0012 atau ITM:ELK-0012"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </div>
        <Button type="submit" isLoading={loading} leftIcon={<ScanLine className="h-4 w-4" />}>
          Cari
        </Button>
      </form>

      {message && (
        <div role="alert" className="space-y-2 rounded-xl border border-danger p-4">
          <p className="flex items-start gap-2 text-sm text-foreground">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            {message}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setMessage(null)}>
              Scan lagi
            </Button>
            {canWrite && (
              <Link to="/barang/baru">
                <Button size="sm">Tambah barang baru</Button>
              </Link>
            )}
          </div>
        </div>
      )}

      {result?.type === 'ITEM' && (
        <Card className="space-y-4 p-4" aria-live="polite">
          <div className="flex items-start gap-3">
            <ItemPhoto photoUrl={result.item.photoUrl} alt={result.item.name} className="h-16 w-16" />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="break-words text-lg font-semibold text-foreground">{result.item.name}</h2>
              <p className="font-mono text-xs text-foreground-muted">{result.item.code}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={result.item.stockStatus} />
                {result.item.kind === 'TOOL' && <StatusBadge status="TOOL" />}
              </div>
            </div>
          </div>
          <p className="text-sm text-foreground">
            Stok:{' '}
            <strong className="font-mono tabular-nums">
              {formatQuantity(result.item.totalStock)} {result.item.unit.name}
            </strong>
          </p>
          {result.item.stocks.length > 0 && (
            <ul className="space-y-1 text-sm text-foreground-muted">
              {result.item.stocks.slice(0, 3).map((s) => (
                <li key={s.locationId}>
                  <span className="font-mono text-xs">{s.locationCode}</span> —{' '}
                  {formatQuantity(s.quantity)} {result.item.unit.name}
                </li>
              ))}
            </ul>
          )}
          {result.item.kind === 'TOOL' && (
            <p className="text-sm text-foreground-muted">Alat dipinjam lewat menu Peminjaman (segera hadir).</p>
          )}
          <div className="flex flex-wrap gap-2">
            {result.allowedActions.map((action) => {
              const cfg = ACTION_CONFIG[action];
              return (
                <Link key={action} to={cfg.to(result.item.id)}>
                  <Button variant={cfg.primary ? 'primary' : 'secondary'}>{cfg.label}</Button>
                </Link>
              );
            })}
            <Button variant="ghost" onClick={() => setResult(null)}>
              Scan berikutnya
            </Button>
          </div>
        </Card>
      )}

      {result?.type === 'LOCATION' && (
        <Card className="space-y-3 p-4" aria-live="polite">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{result.location.name}</h2>
            <p className="break-all font-mono text-xs text-foreground-muted">{result.location.code}</p>
          </div>
          {result.location.contents.length === 0 ? (
            <p className="text-sm text-foreground-muted">Lokasi ini belum berisi barang.</p>
          ) : (
            <ul className="divide-y divide-outline">
              {result.location.contents.map((c) => (
                <li key={c.itemId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link to={`/barang/${c.itemId}`} className="min-w-0 hover:underline">
                    <span className="block truncate font-medium text-foreground">{c.itemName}</span>
                    <span className="font-mono text-xs text-foreground-muted">{c.itemCode}</span>
                  </Link>
                  <span className="shrink-0 font-mono tabular-nums">
                    {formatQuantity(c.quantity)} {c.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" onClick={() => setResult(null)}>
            Scan berikutnya
          </Button>
        </Card>
      )}

      {recent.length > 0 && (
        <section aria-label="Hasil scan terakhir" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Terscan di sesi ini</h2>
          <ul className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <li key={r.code}>
                <button
                  type="button"
                  onClick={() => void lookup(r.code)}
                  className="min-h-[44px] rounded-full border border-outline bg-surface px-3 text-sm hover:bg-surface-variant"
                >
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
