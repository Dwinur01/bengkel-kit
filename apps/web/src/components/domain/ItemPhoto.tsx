import { Package } from 'lucide-react';
import { assetUrl } from '../../api/assets';

export function ItemPhoto({
  photoUrl,
  alt,
  className = 'h-12 w-12',
}: {
  photoUrl: string | null;
  alt: string;
  className?: string;
}) {
  const src = assetUrl(photoUrl);
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-outline bg-surface-variant text-foreground-muted ${className}`}
    >
      {src ? (
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Package className="h-1/2 w-1/2" aria-label="Belum ada foto" />
      )}
    </div>
  );
}
