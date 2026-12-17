import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (type: ToastType, message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toastStyles: Record<ToastType, { wrapper: string; icon: ReactNode }> = {
  success: {
    wrapper: 'border-success bg-success-soft text-success-foreground',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0" />,
  },
  error: {
    wrapper: 'border-danger bg-danger-soft text-danger-foreground',
    icon: <XCircle className="h-5 w-5 shrink-0" />,
  },
  warning: {
    wrapper: 'border-warning bg-warning-soft text-warning-foreground',
    icon: <AlertTriangle className="h-5 w-5 shrink-0" />,
  },
  info: {
    wrapper: 'border-info bg-info-soft text-info-foreground',
    icon: <Info className="h-5 w-5 shrink-0" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, message: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, type, message }]);
      window.setTimeout(() => removeToast(id), 4000);
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-4"
      >
        {toasts.map((t) => {
          const style = toastStyles[t.type];
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-md ${style.wrapper}`}
            >
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true">{style.icon}</span>
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => removeToast(t.id)}
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded opacity-80 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider');
  }
  return ctx;
}
