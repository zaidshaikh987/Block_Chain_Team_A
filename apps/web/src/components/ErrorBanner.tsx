import { AlertCircle, RefreshCw } from 'lucide-react';
import { getErrorMessage, getRequestId } from '@/lib/errors';
import { Button, cn, CopyButton } from './ui';

export function ErrorBanner({
  error,
  message,
  onRetry,
  className,
}: {
  error?: unknown;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const displayMessage = message ?? getErrorMessage(error);
  const requestId = error !== undefined ? getRequestId(error) : null;

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-4 text-red-900 sm:flex-row sm:items-start sm:justify-between',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">{displayMessage}</p>
          {requestId && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-red-700">
              <span className="font-mono">Request ID: {requestId}</span>
              <CopyButton value={requestId} label="Copy ID" className="border-red-200 text-red-700" />
            </div>
          )}
        </div>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          className="border-red-200 text-red-800 hover:bg-red-100 shrink-0"
        >
          Retry
        </Button>
      )}
    </div>
  );
}
