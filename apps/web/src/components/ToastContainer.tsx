import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast, type ToastTone } from '@/context/ToastContext';
import { cn } from './ui';

const TOAST_STYLES: Record<ToastTone, { box: string; icon: typeof CheckCircle2; iconCls: string }> =
  {
    success: {
      box: 'border-emerald-200 bg-white text-slate-900',
      icon: CheckCircle2,
      iconCls: 'text-emerald-600',
    },
    error: {
      box: 'border-red-200 bg-red-50 text-red-950',
      icon: AlertCircle,
      iconCls: 'text-red-600',
    },
    warning: {
      box: 'border-amber-200 bg-amber-50 text-amber-950',
      icon: AlertTriangle,
      iconCls: 'text-amber-600',
    },
    info: {
      box: 'border-slate-200 bg-white text-slate-900',
      icon: Info,
      iconCls: 'text-brand-600',
    },
  };

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.tone];
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'animate-toast-in pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg',
              style.box,
            )}
          >
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconCls)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs opacity-85 break-words">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
