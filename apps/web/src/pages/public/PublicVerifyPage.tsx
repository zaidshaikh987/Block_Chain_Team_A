import { ERROR_CODES, type PublicVerifyReason } from '@supply-chain/contracts';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClockAlert,
  ExternalLink,
  Eye,
  HelpCircle,
  Link2,
  Package,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicJourneyTimeline } from '@/components/Timeline';
import {
  Button,
  Card,
  CopyButton,
  Skeleton,
  StageBadge,
  StatusPill,
} from '@/components/ui';
import { api, type PublicVerificationResponse } from '@/lib/api';
import { getErrorCode, getErrorMessage, getRequestId } from '@/lib/errors';
import {
  formatCountry,
  formatDate,
  isExpired,
  isExpiringSoon,
  PUBLIC_REASON_META,
  truncateHash,
} from '@/lib/format';

function ReasonIcon({ reason }: { reason: PublicVerifyReason }) {
  switch (reason) {
    case 'RECALLED':
      return <AlertOctagon className="h-8 w-8" />;
    case 'REVOKED':
      return <ShieldX className="h-8 w-8" />;
    case 'EXPIRED':
      return <ClockAlert className="h-8 w-8" />;
    case 'BAD_SIGNATURE':
      return <ShieldAlert className="h-8 w-8" />;
    case 'UNKNOWN_TOKEN':
      return <HelpCircle className="h-8 w-8" />;
    case 'BAD_VERSION':
      return <QrCode className="h-8 w-8" />;
  }
}

export function PublicVerifyPage() {
  const { payload = '' } = useParams<{ payload: string }>();
  const [data, setData] = useState<PublicVerificationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [transportError, setTransportError] = useState<{
    message: string;
    rateLimited: boolean;
    requestId: string | null;
  } | null>(null);

  const verify = useCallback(async () => {
    if (!payload) return;
    setLoading(true);
    setTransportError(null);
    try {
      // CRITICAL RULE (docs/frontend/07):
      // HTTP 200 is returned for BOTH authentic and negative outcomes.
      // Always branch on body.authentic and body.reason — NEVER on HTTP status!
      const result = (await api.public.verify(payload)) as PublicVerificationResponse;
      setData(result);
    } catch (err: unknown) {
      const code = getErrorCode(err);
      setData(null);
      setTransportError({
        message: getErrorMessage(err),
        rateLimited: code === ERROR_CODES.RATE_LIMITED,
        requestId: getRequestId(err),
      });
    } finally {
      setLoading(false);
    }
  }, [payload]);

  useEffect(() => {
    void verify();
  }, [verify]);

  const reason = data?.reason ?? null;
  const reasonMeta = reason ? PUBLIC_REASON_META[reason] : null;
  const productExpired = data?.batch ? isExpired(data.batch.expiryDate) : false;
  const productExpiringSoon =
    data?.batch && !productExpired ? isExpiringSoon(data.batch.expiryDate, 30) : false;
  const showRecallBlock =
    reason === 'RECALLED' || data?.batch?.status === 'RECALLED';

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Slim unauthenticated header — zero cookies, zero session UI */}
      <header className="no-print border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <Link
            to="/verify"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 -ml-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Scan another
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-tight text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            VeriChain Check
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pt-5">
        {loading ? (
          <Card className="space-y-4 p-6">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </Card>
        ) : transportError ? (
          <Card className="p-6 text-center space-y-4">
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                transportError.rateLimited
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {transportError.rateLimited ? (
                <ClockAlert className="h-7 w-7" />
              ) : (
                <AlertTriangle className="h-7 w-7" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">
                {transportError.rateLimited
                  ? 'Too Many Verification Requests'
                  : 'Verification Temporarily Unavailable'}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{transportError.message}</p>
              {transportError.requestId && (
                <p className="mt-2 font-mono text-xs text-slate-500">
                  Reference ID: {transportError.requestId}
                </p>
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => void verify()}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              Try Again
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* 1. AUTHENTICITY BANNER */}
            {data.authentic ? (
              <section
                aria-label="Authenticity verified"
                className="animate-fade-up rounded-2xl border border-emerald-300 bg-emerald-600 p-6 text-white shadow-sm"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <CheckCircle2 className="h-7 w-7 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-emerald-100 uppercase">
                      Cryptographic Check Passed
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold">Authentic Product Verified</h1>
                    <p className="mt-1 text-sm text-emerald-50">
                      This QR code signature matches the registered batch in the supply-chain
                      ledger.
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <section
                aria-label="Verification failed"
                className={`animate-fade-up rounded-2xl border p-6 shadow-sm ${
                  reasonMeta?.tone === 'solid-red'
                    ? 'border-red-700 bg-red-600 text-white'
                    : reasonMeta?.tone === 'rose'
                      ? 'border-rose-300 bg-rose-50 text-rose-950'
                      : reasonMeta?.tone === 'amber'
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-slate-300 bg-slate-100 text-slate-900'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
                      reasonMeta?.tone === 'solid-red'
                        ? 'bg-white/15 text-white'
                        : reasonMeta?.tone === 'rose'
                          ? 'bg-rose-100 text-rose-700'
                          : reasonMeta?.tone === 'amber'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {reason ? <ReasonIcon reason={reason} /> : <ShieldX className="h-8 w-8" />}
                  </div>
                  <div>
                    <p className="text-xs font-semibold tracking-wider uppercase opacity-80">
                      Verification Failed{reason ? ` · ${reason}` : ''}
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold">
                      {reasonMeta?.headline ?? 'Unable to Verify Product'}
                    </h1>
                    <p className="mt-1.5 text-sm leading-relaxed opacity-90">
                      {reasonMeta?.body ??
                        'This QR code could not be verified as authentic. Contact the seller before using this product.'}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* 2. RECALL WARNING (directly beneath banner) */}
            {showRecallBlock && (
              <section
                role="alert"
                className="rounded-xl border-2 border-red-700 bg-red-50 p-4 text-red-950"
              >
                <div className="flex items-start gap-3">
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                  <div>
                    <h2 className="text-sm font-bold text-red-800 uppercase">
                      Recall Warning — Do Not Consume or Distribute
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-red-900">
                      This batch has been flagged for recall. Return the sealed product to your
                      retailer or contact the manufacturer immediately.
                    </p>
                    {data.recallReason && (
                      <p className="mt-1.5 rounded-md border border-red-200 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-red-950">
                        Recall notice: {data.recallReason}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 3. PRODUCT BLOCK (whitelisted fields ONLY — no UUIDs!) */}
            {data.product && (
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Package className="h-3.5 w-3.5" />
                      Product Details
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900">
                      {data.product.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {data.product.brand && <span>Brand: {data.product.brand}</span>}
                      {data.product.category && <span>Category: {data.product.category}</span>}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800">
                    {data.product.productCode}
                  </span>
                </div>
              </Card>
            )}

            {/* 4. MANUFACTURER + COUNTRY */}
            {data.manufacturer && (
              <Card className="p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Manufactured By</p>
                    <p className="text-sm font-semibold text-slate-900">{data.manufacturer.name}</p>
                    <p className="text-xs text-slate-600">
                      Origin: {formatCountry(data.manufacturer.country)}
                    </p>
                  </div>
                </div>
              </Card>
            )}

            {/* 5. DATES & BATCH SUMMARY (+ client-side expiry warning even when authentic) */}
            {data.batch && (
              <Card className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Batch Number</p>
                    <p className="font-mono text-sm font-semibold text-slate-900">
                      {data.batch.batchNumber}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StageBadge stage={data.batch.stage} />
                    <StatusPill status={data.batch.status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                  <div className="flex items-start gap-2">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div>
                      <p className="text-[11px] font-medium text-slate-500 uppercase">
                        Manufactured
                      </p>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatDate(data.batch.manufacturingDate)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div>
                      <p className="text-[11px] font-medium text-slate-500 uppercase">Expires</p>
                      <p
                        className={`text-sm font-semibold ${
                          productExpired
                            ? 'text-red-700'
                            : productExpiringSoon
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {formatDate(data.batch.expiryDate)}
                      </p>
                    </div>
                  </div>
                </div>

                {productExpired && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      <strong className="font-semibold">Product past expiry date.</strong> Even
                      though the QR signature is valid, this batch&apos;s printed shelf-life has
                      expired.
                    </span>
                  </div>
                )}

                {productExpiringSoon && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    <ClockAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong className="font-semibold">Expiring soon.</strong> This batch reaches
                      its expiry date within 30 days.
                    </span>
                  </div>
                )}
              </Card>
            )}

            {/* 6. JOURNEY TIMELINE */}
            {data.journey.length > 0 && (
              <Card className="p-5">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">Supply Chain Journey</h2>
                <PublicJourneyTimeline journey={data.journey} />
              </Card>
            )}

            {/* 7. ANCHOR PROOF SECTION (NEVER hidden when anchored === null!) */}
            {data.authentic && (
              data.anchored ? (
                <Card className="p-5 space-y-3 border-emerald-200 bg-emerald-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-emerald-700" />
                      <h2 className="text-sm font-semibold text-emerald-950">
                        Anchored on Blockchain
                      </h2>
                    </div>
                    {data.anchored.polygonScanUrl && (
                      <a
                        href={data.anchored.polygonScanUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
                      >
                        PolygonScan
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="space-y-2 rounded-lg border border-emerald-200/80 bg-white p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Merkle Root</span>
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-slate-900">
                          {truncateHash(data.anchored.merkleRoot, 12, 8)}
                        </code>
                        <CopyButton value={data.anchored.merkleRoot} compact />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <span className="text-slate-500">Tx Hash</span>
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-slate-900">
                          {truncateHash(data.anchored.txHash, 12, 8)}
                        </code>
                        <CopyButton value={data.anchored.txHash} compact />
                      </div>
                    </div>
                  </div>
                </Card>
              ) : (
                <Card className="p-5 border-amber-200 bg-amber-50/50">
                  <div className="flex items-start gap-3">
                    <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                    <div>
                      <h2 className="text-sm font-semibold text-amber-950">
                        Blockchain anchor pending
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                        This product&apos;s journey is verified in our tamper-evident ledger and is
                        queued for its next on-chain Merkle root anchor.
                      </p>
                    </div>
                  </div>
                </Card>
              )
            )}

            {/* 8. SCAN COUNTER & PRINT */}
            {data.authentic && (
              <div className="space-y-2.5 text-center pt-1">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 shadow-xs">
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    {data.scans === 0
                      ? 'Not scanned yet — 0 scans.'
                      : `Scanned ${data.scans} ${data.scans === 1 ? 'time' : 'times'}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-xs hover:bg-slate-50 hover:text-slate-900"
                  >
                    Print Certificate
                  </button>
                </div>
                {data.scans > 100 && (
                  <p className="text-xs text-amber-800">
                    Multiple scans detected? Ensure you are holding the original sealed packaging.
                  </p>
                )}
              </div>
            )}

            {!data.authentic && (
              <div className="pt-2 text-center">
                <Link
                  to="/verify"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Scan Another Product
                </Link>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
