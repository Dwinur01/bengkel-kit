import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Package,
  Wrench,
  XCircle,
} from 'lucide-react';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  success: 'bg-success-soft text-success-foreground',
  warning: 'bg-warning-soft text-warning-foreground',
  danger: 'bg-danger-soft text-danger-foreground',
  info: 'bg-info-soft text-info-foreground',
  neutral: 'bg-surface-variant text-foreground-muted border border-outline',
};

export function Badge({ tone = 'neutral', icon, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium ${toneClasses[tone]} ${className}`}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export type StatusKind =
  | 'AMAN'
  | 'MENIPIS'
  | 'HABIS'
  | 'DIPINJAM'
  | 'TERLAMBAT'
  | 'DIKEMBALIKAN'
  | 'CONSUMABLE'
  | 'TOOL';

const statusConfig: Record<StatusKind, { tone: BadgeTone; label: string; icon: ReactNode }> = {
  AMAN: {
    tone: 'success',
    label: 'Aman',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  MENIPIS: {
    tone: 'warning',
    label: 'Menipis',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
  },
  HABIS: {
    tone: 'danger',
    label: 'Habis',
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
  DIPINJAM: {
    tone: 'info',
    label: 'Dipinjam',
    icon: <Info className="h-3.5 w-3.5" />,
  },
  TERLAMBAT: {
    tone: 'danger',
    label: 'Terlambat',
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  DIKEMBALIKAN: {
    tone: 'success',
    label: 'Dikembalikan',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  CONSUMABLE: {
    tone: 'neutral',
    label: 'Habis pakai',
    icon: <Package className="h-3.5 w-3.5" />,
  },
  TOOL: {
    tone: 'info',
    label: 'Alat',
    icon: <Wrench className="h-3.5 w-3.5" />,
  },
};

export function StatusBadge({ status, className = '' }: { status: StatusKind; className?: string }) {
  const cfg = statusConfig[status];
  return (
    <Badge tone={cfg.tone} icon={cfg.icon} className={className}>
      {cfg.label}
    </Badge>
  );
}
