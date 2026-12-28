import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '@bengkelkit/shared';
import { Button } from '../ui';

export function Pagination({
  meta,
  onPageChange,
  noun = 'barang',
}: {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  noun?: string;
}) {
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);

  return (
    <nav
      aria-label="Paginasi"
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <p className="text-sm text-foreground-muted">
        Menampilkan <span className="font-semibold text-foreground">{from}–{to}</span> dari{' '}
        <span className="font-semibold text-foreground">{meta.total}</span> {noun}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<ChevronLeft className="h-4 w-4" />}
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          Sebelumnya
        </Button>
        <span className="min-w-[88px] text-center text-sm text-foreground-muted">
          Hal. {meta.page} / {meta.totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          rightIcon={<ChevronRight className="h-4 w-4" />}
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          Berikutnya
        </Button>
      </div>
    </nav>
  );
}
