import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ConanToastKind = 'success' | 'info' | 'error';

export interface ConanToastItem {
  id: string;
  message: string;
  kind: ConanToastKind;
}

interface ConanToastStackProps {
  toasts: ConanToastItem[];
  onDismiss: (id: string) => void;
}

export function ConanToastStack({ toasts, onDismiss }: ConanToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'error'
            ? AlertCircle
            : toast.kind === 'success'
              ? CheckCircle2
              : Info;
        const accentClass =
          toast.kind === 'error'
            ? 'text-rose-600 dark:text-rose-400'
            : toast.kind === 'success'
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-300';

        return (
          <div
            key={toast.id}
            role="status"
            className="conan-fade-up pointer-events-auto flex items-center gap-2.5 rounded-xl border border-slate-900/12 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 shadow-lg dark:border-white/12 dark:bg-[#141821] dark:text-slate-100"
          >
            <Icon className={`h-4 w-4 shrink-0 ${accentClass}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-900/6 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
