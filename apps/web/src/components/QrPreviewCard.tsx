import { ERROR_CODES } from '@supply-chain/contracts';
import {
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  ShieldOff,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  api,
  fetchBatchQrBlob,
  type BatchRecord,
  type QrRevokeResponse,
  type QrRotateResponse,
} from '@/lib/api';
import { getErrorCode, getErrorMessage } from '@/lib/errors';
import { formatDate, formatRelativeTime } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, Card, ConfirmDialog, CopyButton, QrStatusBadge, Skeleton } from './ui';

export function QrPreviewCard({
  batch,
  onBatchChanged,
  initialPayload,
}: {
  batch: BatchRecord;
  onBatchChanged: () => void;
  initialPayload?: string | null;
}) {
  const { user, handleApiError } = useAuth();
  const { pushToast } = useToast();

  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [payload, setPayload] = useState<string | null>(initialPayload ?? null);
  const [loading, setLoading] = useState(true);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<'rotate' | 'revoke' | null>(null);
  const [confirmAction, setConfirmAction] = useState<'rotate' | 'revoke' | null>(null);

  const isRecalled = batch.status === 'RECALLED';
  const activeQr = batch.qrTokens?.[0] ?? null;

  // Per docs/frontend/05-role-navigation.md & DIV-01:
  // RETAILER NEVER sees QR rotation or revocation!
  const isAdmin = user?.role === 'ADMIN';
  const isOwnerManufacturer =
    user?.role === 'MANUFACTURER' && batch.product?.manufacturerId === user.organizationId;
  const isNonRetailerHolder =
    (user?.role === 'DISTRIBUTOR' || user?.role === 'WAREHOUSE') &&
    batch.currentHolderId === user.organizationId;
  const canManageQr =
    !isRecalled && (isAdmin || isOwnerManufacturer || isNonRetailerHolder);

  const loadQr = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRevoked(false);
    try {
      const result = await fetchBatchQrBlob(batch.id, 'png');
      setPngUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return result.objectUrl;
      });
      if (result.payload) {
        setPayload(result.payload);
      }
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      if (getErrorCode(err) === ERROR_CODES.QR_REVOKED) {
        setRevoked(true);
        setPngUrl(null);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [batch.id, handleApiError]);

  useEffect(() => {
    void loadQr();
    return () => {
      setPngUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadQr]);

  const downloadFormat = useCallback(
    async (format: 'png' | 'svg') => {
      try {
        const result = await fetchBatchQrBlob(batch.id, format);
        const link = document.createElement('a');
        link.href = result.objectUrl;
        link.download = `${batch.batchNumber}-qr.${format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(result.objectUrl), 1000);
      } catch (err: unknown) {
        if (handleApiError(err)) return;
        pushToast({
          tone: 'error',
          title: `Could not download QR ${format.toUpperCase()}`,
          description: getErrorMessage(err),
        });
      }
    },
    [batch.batchNumber, batch.id, handleApiError, pushToast],
  );

  const handleRotate = useCallback(async () => {
    setActionBusy('rotate');
    try {
      const rotated = (await api.batches.rotateQr(batch.id)) as QrRotateResponse;
      setPayload(rotated.payload);
      pushToast({
        tone: 'success',
        title: 'QR code rotated',
        description: 'Previous label is now revoked and a new signed code is active.',
      });
      setConfirmAction(null);
      onBatchChanged();
      await loadQr();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({
        tone: 'error',
        title: 'QR rotation failed',
        description: getErrorMessage(err),
      });
    } finally {
      setActionBusy(null);
    }
  }, [batch.id, handleApiError, loadQr, onBatchChanged, pushToast]);

  const handleRevoke = useCallback(async () => {
    setActionBusy('revoke');
    try {
      const res = (await api.batches.revokeQr(batch.id)) as QrRevokeResponse;
      setPayload(null);
      pushToast({
        tone: 'warning',
        title: 'QR code revoked',
        description: `${res.revokedCount} active token(s) revoked.`,
      });
      setConfirmAction(null);
      onBatchChanged();
      await loadQr();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({
        tone: 'error',
        title: 'QR revocation failed',
        description: getErrorMessage(err),
      });
    } finally {
      setActionBusy(null);
    }
  }, [batch.id, handleApiError, loadQr, onBatchChanged, pushToast]);

  const publicUrl = payload ? `${window.location.origin}/v/${encodeURIComponent(payload)}` : null;

  return (
    <Card className="p-6">
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex w-full shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 lg:w-72">
          {loading ? (
            <Skeleton className="h-52 w-52 rounded-lg" />
          ) : revoked || isRecalled ? (
            <div className="flex h-52 w-52 flex-col items-center justify-center rounded-lg border-2 border-dashed border-red-300 bg-red-50/70 p-4 text-center">
              <ShieldOff className="mb-2 h-10 w-10 text-red-600" />
              <p className="text-sm font-semibold text-red-800">QR Revoked</p>
              <p className="mt-1 text-xs text-red-700">
                {isRecalled
                  ? 'All QR codes were revoked by batch recall.'
                  : 'No active QR code exists for this batch.'}
              </p>
            </div>
          ) : error ? (
            <div className="flex h-52 w-52 flex-col items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-4 text-center">
              <QrCode className="mb-2 h-8 w-8 text-amber-600" />
              <p className="text-xs font-medium text-amber-900">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => void loadQr()}>
                Retry
              </Button>
            </div>
          ) : pngUrl ? (
            <img
              src={pngUrl}
              alt={`QR code for batch ${batch.batchNumber}`}
              className="h-52 w-52 rounded-lg border border-slate-200 bg-white p-2 shadow-xs"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Batch Verification QR Label</h3>
              <p className="mt-0.5 text-sm text-slate-600">
                HMAC-SHA256 signed payload encoded at ECC Level M for public consumer verification.
              </p>
            </div>
            {revoked || isRecalled ? (
              <QrStatusBadge status="REVOKED" />
            ) : activeQr ? (
              <QrStatusBadge status={activeQr.status} />
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Total Scans</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {activeQr ? activeQr.scanCount : 0}
              </p>
              <p className="text-[11px] text-slate-500">
                {activeQr && activeQr.scanCount > 0
                  ? `Last scan ${formatRelativeTime(activeQr.lastScanAt)}`
                  : 'Not scanned yet — 0 scans.'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Expires</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {activeQr ? formatDate(activeQr.expiresAt) : '—'}
              </p>
              <p className="text-[11px] text-slate-500">Signed link validity</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Mode</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Batch-Level QR</p>
              <p className="text-[11px] text-slate-500">No login required to scan</p>
            </div>
          </div>

          {payload && !revoked && !isRecalled && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600">
                  Signed Payload (<code className="font-mono text-[11px]">X-QR-Payload</code>)
                </p>
                <div className="flex items-center gap-2">
                  <CopyButton value={payload} label="Copy payload" />
                  {publicUrl && <CopyButton value={publicUrl} label="Copy verify URL" />}
                </div>
              </div>
              <p className="break-all font-mono text-xs text-slate-800">{payload}</p>
            </div>
          )}

          <div className="no-print flex flex-wrap items-center gap-2 pt-1">
            {!revoked && !isRecalled && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void downloadFormat('png')}
                >
                  Download PNG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void downloadFormat('svg')}
                >
                  Download SVG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => window.print()}
                >
                  Print Label
                </Button>
                {payload && (
                  <a
                    href={`/v/${encodeURIComponent(payload)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-md border border-brand-200 bg-brand-50 px-3 text-xs font-medium text-brand-700 hover:bg-brand-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview Public Page
                  </a>
                )}
              </>
            )}

            {canManageQr && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => setConfirmAction('rotate')}
                  loading={actionBusy === 'rotate'}
                >
                  Rotate QR
                </Button>
                {!revoked && (
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<ShieldOff className="h-3.5 w-3.5" />}
                    onClick={() => setConfirmAction('revoke')}
                    loading={actionBusy === 'revoke'}
                  >
                    Revoke QR
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction === 'rotate'}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void handleRotate()}
        title="Rotate QR code?"
        description="The existing printed QR label will immediately stop verifying as authentic and a brand-new signed token will be generated. Download and reprint the new label right away."
        confirmLabel="Rotate QR"
        loading={actionBusy === 'rotate'}
      />
      <ConfirmDialog
        open={confirmAction === 'revoke'}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void handleRevoke()}
        title="Revoke active QR code?"
        description="Public scanners will immediately see 'QR Code No Longer Valid' until a new QR code is issued via rotation."
        confirmLabel="Revoke QR"
        danger
        loading={actionBusy === 'revoke'}
      />
    </Card>
  );
}
