import type { ReactNode } from 'react';
import { Button, Modal } from '../ui';

/** Konfirmasi ringkasan sebelum menyimpan transaksi (IN-05, DESIGN.md "Konfirmasi"). */
export function ReviewDialog({
  open,
  onClose,
  onConfirm,
  isLoading,
  title,
  confirmLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isLoading?: boolean;
  title: string;
  confirmLabel: string;
  children: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} type="button">
            Periksa lagi
          </Button>
          <Button onClick={onConfirm} isLoading={isLoading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-foreground">{children}</div>
    </Modal>
  );
}
