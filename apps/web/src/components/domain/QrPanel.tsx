import { useQuery } from '@tanstack/react-query';
import { Download, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchQrBlob, type QrTarget } from '../../api/items';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton, useToast } from '../ui';

function safeFileName(code: string) {
  return `QR-${code.replace(/[^A-Za-z0-9_-]+/g, '_')}.png`;
}

/** Pratinjau dan unduhan QR. Hanya Admin/Petugas yang diizinkan API, jadi panel ini hanya untuk mereka. */
export function QrPanel({ target, code }: { target: QrTarget; code: string }) {
  const { showToast } = useToast();
  const [src, setSrc] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['qr', target.kind, target.id],
    queryFn: () => fetchQrBlob(target),
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!data) return;
    const url = URL.createObjectURL(data);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [data]);

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await fetchQrBlob(target, true);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = safeFileName(code);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      showToast('error', 'Gagal mengunduh QR. Coba lagi.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <span className="inline-flex items-center gap-2">
            <QrCode className="h-4 w-4" aria-hidden="true" /> Kode QR
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-3">
          {isLoading && <Skeleton className="h-40 w-40" />}
          {isError && (
            <p className="text-sm text-danger" role="alert">
              QR tidak dapat dimuat.
            </p>
          )}
          {src && (
            <img
              src={src}
              alt={`Kode QR ${code}`}
              className="h-40 w-40 rounded-md border border-outline bg-white p-1"
            />
          )}
          <p className="break-all text-center font-mono text-xs text-foreground-muted">{code}</p>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleDownload}
            isLoading={downloading}
            disabled={!src}
          >
            Unduh QR
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
