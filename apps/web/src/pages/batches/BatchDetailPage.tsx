import { ERROR_CODES } from '@supply-chain/contracts';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  History,
  Link2,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { QrPreviewCard } from '@/components/QrPreviewCard';
import { StageStepper } from '@/components/StageStepper';
import { CustodyTimeline } from '@/components/Timeline';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StageBadge,
  StatusPill,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  api,
  type BatchRecord,
  type ChainVerifyResult,
  type CustodyEventRecord,
  type DirectoryOrg,
  type MerkleProofResponse,
} from '@/lib/api';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/lib/errors';
import {
  formatDate,
  formatDateTime,
  isExpired,
  makeIdempotencyKey,
  NEXT_ORG_TYPE_LINEAR,
  ORG_TYPE_META,
  toDateInputValue,
  truncateHash,
} from '@/lib/format';

type TabKey = 'overview' | 'timeline' | 'qr' | 'ledger';
type MilestoneType = 'SHIPPED' | 'RECEIVED' | 'STORED' | 'LISTED_FOR_SALE';

export function BatchDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { user, handleApiError } = useAuth();
  const { pushToast } = useToast();

  const initialQrPayload =
    (location.state as { initialQrPayload?: string | null } | null)?.initialQrPayload ?? null;
  const activeTab = (params.get('tab') as TabKey | null) ?? 'overview';

  const [batch, setBatch] = useState<BatchRecord | null>(null);
  const [history, setHistory] = useState<CustodyEventRecord[]>([]);
  const [verifyResult, setVerifyResult] = useState<ChainVerifyResult | null>(null);
  const [proof, setProof] = useState<MerkleProofResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-transfer Edit state
  const [editQty, setEditQty] = useState('');
  const [editMfg, setEditMfg] = useState('');
  const [editExp, setEditExp] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  // Action Modals
  const [transferOpen, setTransferOpen] = useState(false);
  const [directory, setDirectory] = useState<DirectoryOrg[]>([]);
  const [toOrgId, setToOrgId] = useState('');
  const [trLocation, setTrLocation] = useState('');
  const [trNote, setTrNote] = useState('');
  const [trBusy, setTrBusy] = useState(false);
  const [trError, setTrError] = useState<string | null>(null);
  const trIdemRef = useRef(makeIdempotencyKey());

  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [msType, setMsType] = useState<MilestoneType>('SHIPPED');
  const [msLocation, setMsLocation] = useState('');
  const [msNote, setMsNote] = useState('');
  const [msBusy, setMsBusy] = useState(false);
  const [msError, setMsError] = useState<string | null>(null);

  const [sellOpen, setSellOpen] = useState(false);
  const [sellLocation, setSellLocation] = useState('');
  const [sellNote, setSellNote] = useState('');
  const [sellBusy, setSellBusy] = useState(false);

  const [recallOpen, setRecallOpen] = useState(false);
  const [recallReason, setRecallReason] = useState('');
  const [recallLocation, setRecallLocation] = useState('');
  const [recallBusy, setRecallBusy] = useState(false);
  const [recallError, setRecallError] = useState<string | null>(null);

  const setTab = (tab: TabKey) => {
    setParams({ tab }, { replace: true });
  };

  const loadCore = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [b, h] = await Promise.all([
        api.batches.getById(id) as Promise<BatchRecord>,
        api.batches.history(id) as Promise<{ batchId: string; data: CustodyEventRecord[] }>,
      ]);
      setBatch(b);
      setHistory(h.data);
      setEditQty(String(b.quantity));
      setEditMfg(toDateInputValue(b.manufacturingDate));
      setEditExp(toDateInputValue(b.expiryDate));
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, id]);

  const loadLedger = useCallback(async () => {
    if (!id) return;
    setLedgerLoading(true);
    try {
      const [v, p] = await Promise.all([
        api.ledger.verifyBatch(id) as Promise<ChainVerifyResult>,
        api.ledger.proof(id) as Promise<MerkleProofResponse>,
      ]);
      setVerifyResult(v);
      setProof(p);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not load ledger proof', description: getErrorMessage(err) });
    } finally {
      setLedgerLoading(false);
    }
  }, [handleApiError, id, pushToast]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  useEffect(() => {
    if (activeTab === 'ledger' && !verifyResult && !ledgerLoading) {
      void loadLedger();
    }
  }, [activeTab, ledgerLoading, loadLedger, verifyResult]);

  const isRecalled = batch?.status === 'RECALLED';
  const isSold = batch?.status === 'SOLD';
  const isTerminal = isRecalled || isSold;
  const isAdmin = user?.role === 'ADMIN';
  const isHolder = Boolean(user?.organizationId && batch?.currentHolderId === user.organizationId);
  const isOwnerManufacturer =
    user?.role === 'MANUFACTURER' && batch?.product?.manufacturerId === user.organizationId;

  const hasTransfers = history.some((e) => e.type === 'TRANSFER_INITIATED');
  const canEditBatch = isOwnerManufacturer && batch?.status === 'ACTIVE' && !hasTransfers;
  // Per docs/frontend/05 (linear mode): RETAILER never initiates transfer; ADMIN has no org.
  const canInitiateTransfer =
    !isAdmin && user?.role !== 'RETAILER' && isHolder && batch?.status === 'ACTIVE';
  const canRecordMilestone = !isAdmin && isHolder && !isTerminal;
  const canSell = user?.role === 'RETAILER' && isHolder && batch?.status === 'ACTIVE';
  const canRecall = isAdmin && !isTerminal;

  const openTransferModal = async () => {
    setTrError(null);
    setToOrgId('');
    trIdemRef.current = makeIdempotencyKey();
    setTransferOpen(true);
    try {
      const nextType = user?.organization?.type
        ? NEXT_ORG_TYPE_LINEAR[user.organization.type]
        : null;
      const res = (await api.organizations.directory(nextType ?? undefined)) as {
        data: DirectoryOrg[];
      };
      // DIV-10: directory does not exclude caller org — filter client-side.
      const filtered = res.data.filter(
        (org) => org.id !== user?.organizationId && (!nextType || org.type === nextType),
      );
      setDirectory(filtered);
      if (filtered[0]) setToOrgId(filtered[0].id);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setTrError(getErrorMessage(err));
    }
  };

  const handleSavePreTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setEditFieldErrors({});
    setSavingEdit(true);
    try {
      await api.batches.update(id, {
        quantity: Number(editQty),
        manufacturingDate: new Date(`${editMfg}T08:00:00.000Z`).toISOString(),
        expiryDate: new Date(`${editExp}T08:00:00.000Z`).toISOString(),
      });
      pushToast({ tone: 'success', title: 'Batch updated' });
      await loadCore();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setEditFieldErrors(parsed.fields);
      setEditError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleInitiateTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setTrError(null);
    setTrBusy(true);
    try {
      await api.custody.initiateTransfer(
        {
          batchId: id,
          toOrgId,
          ...(trLocation.trim() ? { locationText: trLocation.trim() } : {}),
          ...(trNote.trim() ? { note: trNote.trim() } : {}),
        },
        trIdemRef.current,
      );
      pushToast({ tone: 'success', title: 'Transfer initiated', description: 'Awaiting target acceptance.' });
      setTransferOpen(false);
      setTrNote('');
      setTrLocation('');
      await loadCore();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const code = getErrorCode(err);
      if (code === ERROR_CODES.IDEMPOTENCY_CONFLICT) {
        trIdemRef.current = makeIdempotencyKey();
      }
      if (code === ERROR_CODES.BATCH_RECALLED || code === ERROR_CODES.CUSTODY_NOT_HOLDER) {
        await loadCore();
      }
      setTrError(getErrorMessage(err));
    } finally {
      setTrBusy(false);
    }
  };

  const handleMilestone = async (e: FormEvent) => {
    e.preventDefault();
    setMsError(null);
    setMsBusy(true);
    try {
      await api.custody.recordMilestone(id, {
        type: msType,
        ...(msLocation.trim() ? { locationText: msLocation.trim() } : {}),
        ...(msNote.trim() ? { note: msNote.trim() } : {}),
      });
      pushToast({ tone: 'success', title: 'Milestone recorded' });
      setMilestoneOpen(false);
      setMsLocation('');
      setMsNote('');
      setVerifyResult(null);
      await loadCore();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setMsError(getErrorMessage(err));
    } finally {
      setMsBusy(false);
    }
  };

  const handleSell = async (e: FormEvent) => {
    e.preventDefault();
    setSellBusy(true);
    try {
      await api.custody.sellBatch(id, {
        ...(sellLocation.trim() ? { locationText: sellLocation.trim() } : {}),
        ...(sellNote.trim() ? { note: sellNote.trim() } : {}),
      });
      pushToast({ tone: 'success', title: 'Batch marked as SOLD' });
      setSellOpen(false);
      setVerifyResult(null);
      await loadCore();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not mark sold', description: getErrorMessage(err) });
      await loadCore();
    } finally {
      setSellBusy(false);
    }
  };

  const handleRecall = async (e: FormEvent) => {
    e.preventDefault();
    setRecallError(null);
    setRecallBusy(true);
    try {
      await api.custody.recallBatch(id, {
        reason: recallReason.trim(),
        ...(recallLocation.trim() ? { locationText: recallLocation.trim() } : {}),
      });
      pushToast({
        tone: 'warning',
        title: 'Batch recalled',
        description: 'All active QR codes on this batch have been revoked.',
      });
      setRecallOpen(false);
      setVerifyResult(null);
      await loadCore();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setRecallError(parsed.fields.reason ?? getErrorMessage(err));
    } finally {
      setRecallBusy(false);
    }
  };

  const verifySnippet =
    proof?.anchored && proof.leafHash && proof.merkleRoot
      ? `node -e "const c=require('crypto'),s=h=>Buffer.from(h.replace(/^0x/,''),'hex');let h=s('${proof.leafHash}');for(const p of ${JSON.stringify(proof.proof)}){const x=s(p);h=c.createHash('sha256').update(Buffer.concat([Buffer.from([1]),Buffer.compare(h,x)<=0?h:x,Buffer.compare(h,x)<=0?x:h])).digest();}console.log('computed=0x'+h.toString('hex'),'match=',('0x'+h.toString('hex'))==='${proof.merkleRoot.toLowerCase()}');"`
      : '';

  return (
    <div className="space-y-6">
      {/* DOMINANT STICKY RECALL ALERT (docs/frontend/06 §3) */}
      {isRecalled && batch && (
        <div
          role="alert"
          className="sticky top-16 z-20 -mx-4 border-y-2 border-red-800 bg-red-600 px-4 py-4 text-white shadow-lg sm:-mx-6 sm:rounded-xl sm:border-2 sm:px-6 lg:mx-0"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0" />
              <div>
                <h2 className="text-base font-bold tracking-tight uppercase">
                  BATCH RECALLED — DO NOT DISTRIBUTE OR SELL
                </h2>
                {batch.recallReason && (
                  <p className="mt-0.5 text-sm text-red-50">{batch.recallReason}</p>
                )}
              </div>
            </div>
            <Badge className="border-red-300 bg-white/15 text-white shrink-0">
              All QR codes revoked
            </Badge>
          </div>
        </div>
      )}

      <div>
        <Link
          to="/batches"
          className="no-print mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Batches
        </Link>
        {batch ? (
          <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950 shadow-md">
            <img
              src={
                batch.stage === 'AT_MANUFACTURER'
                  ? '/carousel/stage-1-manufacturer.jpg'
                  : batch.stage === 'AT_DISTRIBUTOR'
                    ? '/carousel/stage-2-distributor.jpg'
                    : batch.stage === 'AT_WAREHOUSE'
                      ? '/carousel/stage-3-warehouse.jpg'
                      : batch.stage === 'AT_RETAILER'
                        ? '/carousel/stage-4-retailer.jpg'
                        : '/carousel/stage-5-customer.jpg'
              }
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className={`absolute inset-0 bg-gradient-to-r ${
                isRecalled
                  ? 'from-red-950/95 via-red-900/88 to-red-950/80'
                  : 'from-slate-950/92 via-slate-900/78 to-teal-950/65'
              }`}
            />
            <div className="relative flex flex-col gap-4 p-6 text-white sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1.5">
                <p className="font-mono text-xs font-semibold tracking-wider text-emerald-300 uppercase">
                  {batch.product?.productCode ?? 'BATCH'}
                </p>
                <h1 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
                  {batch.batchNumber}
                </h1>
                <p className="text-sm text-slate-200">
                  {batch.product?.name ?? 'Product'} · Holder:{' '}
                  <span className="font-semibold text-white">
                    {batch.currentHolder?.name ?? '—'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StageBadge stage={batch.stage} className="bg-black/40 text-white border-white/25 backdrop-blur-sm" />
                <StatusPill status={batch.status} />
              </div>
            </div>
          </section>
        ) : (
          <PageHeader eyebrow="Batch Detail" title="Loading batch…" />
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadCore()} />}

      {loading ? (
        <Card className="p-6 space-y-4">
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-44 w-full" />
        </Card>
      ) : batch ? (
        <>
          <StageStepper stage={batch.stage} status={batch.status} className="no-print" />

          {/* Tabs */}
          <div className="no-print flex gap-1 overflow-x-auto border-b border-slate-200">
            {(
              [
                { id: 'overview', label: 'Overview & Actions', icon: ClipboardCheck },
                { id: 'timeline', label: `Timeline (${history.length})`, icon: History },
                { id: 'qr', label: 'QR Label', icon: QrCode },
                { id: 'ledger', label: 'Ledger & Proof', icon: ShieldCheck },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'border-brand-600 text-brand-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Card className={`p-6 ${isRecalled ? 'opacity-80 grayscale-[30%]' : ''}`}>
                  <h3 className="mb-4 text-sm font-semibold text-slate-900">Batch Summary</h3>
                  <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-slate-500">Product</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        <Link
                          to={`/products/${batch.productId}`}
                          className="text-brand-700 hover:underline"
                        >
                          {batch.product?.name ?? 'View product'}
                        </Link>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Quantity</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {batch.quantity.toLocaleString()} units
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Current Holder</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {batch.currentHolder?.name ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Manufactured</dt>
                      <dd className="mt-0.5 text-slate-900">{formatDate(batch.manufacturingDate)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Expiry Date</dt>
                      <dd
                        className={`mt-0.5 font-medium ${
                          isExpired(batch.expiryDate) ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {formatDate(batch.expiryDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">QR Scans</dt>
                      <dd className="mt-0.5 text-slate-900">
                        {batch.qrTokens?.[0]?.scanCount ?? 0}
                      </dd>
                    </div>
                  </dl>
                </Card>

                {/* Pre-transfer edit for owning MANUFACTURER */}
                {isOwnerManufacturer && (
                  <Card className="p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Edit Batch Metadata
                        </h3>
                        <p className="text-xs text-slate-500">
                          {isRecalled
                            ? 'Locked: batch has been recalled.'
                            : hasTransfers || batch.status !== 'ACTIVE'
                              ? 'Locked after transfer initiation to preserve custody integrity.'
                              : 'Allowed before any transfer is initiated.'}
                        </p>
                      </div>
                    </div>
                    {editError && <ErrorBanner message={editError} />}
                    <form
                      onSubmit={(e) => void handleSavePreTransfer(e)}
                      className="grid grid-cols-1 gap-4 sm:grid-cols-3"
                    >
                      <Input
                        id="edit-qty"
                        label="Quantity"
                        type="number"
                        min={1}
                        disabled={!canEditBatch}
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        error={editFieldErrors.quantity}
                      />
                      <Input
                        id="edit-mfg"
                        label="Mfg Date"
                        type="date"
                        disabled={!canEditBatch}
                        value={editMfg}
                        onChange={(e) => setEditMfg(e.target.value)}
                        error={editFieldErrors.manufacturingDate}
                      />
                      <Input
                        id="edit-exp"
                        label="Expiry Date"
                        type="date"
                        disabled={!canEditBatch}
                        value={editExp}
                        onChange={(e) => setEditExp(e.target.value)}
                        error={editFieldErrors.expiryDate}
                      />
                      {canEditBatch && (
                        <div className="sm:col-span-3 flex justify-end">
                          <Button type="submit" size="sm" loading={savingEdit}>
                            Save Changes
                          </Button>
                        </div>
                      )}
                    </form>
                  </Card>
                )}
              </div>

              {/* Action Panel */}
              <Card className="p-6 space-y-4 h-fit">
                <h3 className="text-sm font-semibold text-slate-900">Custody Actions</h3>
                <div className="space-y-2.5">
                  {canInitiateTransfer && (
                    <Button
                      className="w-full"
                      icon={<Send className="h-4 w-4" />}
                      onClick={() => void openTransferModal()}
                    >
                      Initiate Custody Transfer
                    </Button>
                  )}

                  {canRecordMilestone && (
                    <Button
                      variant="outline"
                      className="w-full"
                      icon={<ClipboardCheck className="h-4 w-4" />}
                      onClick={() => {
                        setMsError(null);
                        setMilestoneOpen(true);
                      }}
                    >
                      Record Handling Milestone
                    </Button>
                  )}

                  {canSell && (
                    <Button
                      variant="secondary"
                      className="w-full"
                      icon={<ShoppingBag className="h-4 w-4" />}
                      onClick={() => setSellOpen(true)}
                    >
                      Mark Sold to Customer
                    </Button>
                  )}

                  {canRecall && (
                    <Button
                      variant="danger"
                      className="w-full"
                      icon={<AlertOctagon className="h-4 w-4" />}
                      onClick={() => {
                        setRecallError(null);
                        setRecallOpen(true);
                      }}
                    >
                      Recall Batch (Admin)
                    </Button>
                  )}

                  {!canInitiateTransfer &&
                    !canRecordMilestone &&
                    !canSell &&
                    !canRecall && (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                        {isRecalled
                          ? 'Locked: batch has been recalled.'
                          : isSold
                            ? 'This batch is in terminal SOLD status.'
                            : batch.status === 'IN_TRANSIT'
                              ? 'A custody transfer is currently pending. Resolve it in the Transfers tab before taking new actions.'
                              : 'No mutating custody actions are available for your role or current holder status.'}
                      </p>
                    )}
                </div>
              </Card>
            </div>
          )}

          {/* TAB: TIMELINE */}
          {activeTab === 'timeline' && (
            <Card className="p-6">
              {history.length > 0 ? (
                <CustodyTimeline events={history} onSelectProof={() => setTab('ledger')} />
              ) : (
                <EmptyState
                  icon={<History className="h-6 w-6" />}
                  title="No custody events recorded for this batch."
                  action={
                    <Button variant="outline" size="sm" onClick={() => void loadCore()}>
                      Refresh
                    </Button>
                  }
                />
              )}
            </Card>
          )}

          {/* TAB: QR */}
          {activeTab === 'qr' && (
            <QrPreviewCard
              batch={batch}
              initialPayload={initialQrPayload}
              onBatchChanged={() => void loadCore()}
            />
          )}

          {/* TAB: LEDGER & PROOF */}
          {activeTab === 'ledger' && (
            <div className="space-y-5">
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  loading={ledgerLoading}
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => void loadLedger()}
                >
                  Re-verify Chain &amp; Proof
                </Button>
              </div>

              {ledgerLoading && !verifyResult ? (
                <Card className="p-6 space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-36 w-full" />
                </Card>
              ) : (
                <>
                  {/* Hash-chain verify result */}
                  {verifyResult && (
                    <Card
                      className={`p-5 ${
                        verifyResult.valid
                          ? 'border-emerald-200 bg-emerald-50/60'
                          : 'border-red-300 bg-red-50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {verifyResult.valid ? (
                          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" />
                        ) : (
                          <ShieldAlert className="h-6 w-6 shrink-0 text-red-700" />
                        )}
                        <div>
                          <h3
                            className={`text-sm font-semibold ${
                              verifyResult.valid ? 'text-emerald-950' : 'text-red-900'
                            }`}
                          >
                            {verifyResult.valid
                              ? `Hash Chain Verified (${verifyResult.checkedEvents} event${
                                  verifyResult.checkedEvents === 1 ? '' : 's'
                                } intact)`
                              : `Integrity Break Detected at Sequence #${verifyResult.brokenAtSeq ?? '?'}`}
                          </h3>
                          <p
                            className={`mt-1 text-xs ${
                              verifyResult.valid ? 'text-emerald-800' : 'text-red-800'
                            }`}
                          >
                            {verifyResult.valid
                              ? 'Every custody event recomputes cleanly from genesis (64 zeros) through the latest ledger entry.'
                              : verifyResult.reason ?? 'Recomputed SHA-256 chain does not match stored hashes.'}
                          </p>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* Merkle proof card */}
                  {proof && !proof.anchored ? (
                    <Card className="border-amber-200 bg-amber-50/50 p-6">
                      <div className="flex items-start gap-3">
                        <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div>
                          <h3 className="text-sm font-semibold text-amber-950">
                            Pending blockchain anchoring
                          </h3>
                          <p className="mt-1 text-xs text-amber-900/90">
                            Your events are hash-chained locally and queued for the next anchor
                            cycle.
                          </p>
                        </div>
                      </div>
                    </Card>
                  ) : proof && proof.anchored ? (
                    <Card className="p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-5 w-5 text-emerald-700" />
                          <h3 className="text-base font-semibold text-slate-900">
                            Merkle Inclusion Proof
                          </h3>
                          {proof.verifiedLocally && (
                            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                              Verified locally
                            </Badge>
                          )}
                        </div>
                        {proof.polygonScanUrl && (
                          <a
                            href={proof.polygonScanUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                          >
                            View on PolygonScan
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                        {[
                          { label: 'Anchored Event Seq', value: `#${proof.seq ?? '—'} (leaf index ${proof.leafIndex ?? '—'})` },
                          { label: 'Block / Chain ID', value: `Block ${proof.blockNumber ?? '—'} · Chain ${proof.chainId ?? '—'}` },
                          { label: 'Anchored At', value: formatDateTime(proof.anchoredAt) },
                          { label: 'Contract Address', value: truncateHash(proof.contractAddr, 12, 8), raw: proof.contractAddr },
                        ].map((row) => (
                          <div key={row.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <p className="text-slate-500">{row.label}</p>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="font-mono font-medium text-slate-900">{row.value}</span>
                              {row.raw && <CopyButton value={row.raw} compact />}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2.5 text-xs">
                        {[
                          { label: 'Payload Hash', val: proof.payloadHash },
                          { label: 'Leaf Hash (0x00 || seq || hash)', val: proof.leafHash },
                          { label: 'Merkle Root', val: proof.merkleRoot },
                          { label: 'Tx Hash', val: proof.txHash },
                        ].map((item) => (
                          <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-600">{item.label}</span>
                              {item.val && <CopyButton value={item.val} label="Copy" compact />}
                            </div>
                            <p className="mt-1 break-all font-mono text-[11px] text-slate-900">
                              {item.val ?? '—'}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-medium text-slate-600">
                          Sibling Proof Path ({proof.proof.length} node{proof.proof.length === 1 ? '' : 's'})
                        </p>
                        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-100">
                          {JSON.stringify(proof.proof, null, 2)}
                        </pre>
                      </div>

                      {verifySnippet && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-600">
                              Independent Node.js Verification Command
                            </p>
                            <CopyButton value={verifySnippet} label="Copy command" />
                          </div>
                          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                            {verifySnippet}
                          </pre>
                        </div>
                      )}
                    </Card>
                  ) : null}
                </>
              )}
            </div>
          )}
        </>
      ) : null}

      {/* Modal: Initiate Transfer */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Initiate Custody Transfer"
        description="Hand off this batch to the next approved organization in the supply chain."
      >
        <form onSubmit={(e) => void handleInitiateTransfer(e)} className="space-y-4">
          {trError && <ErrorBanner message={trError} />}
          {directory.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              No eligible approved destination organizations found for the next linear stage.
            </p>
          ) : (
            <Select
              id="tr-to"
              label="Destination Organization"
              required
              value={toOrgId}
              onChange={(e) => setToOrgId(e.target.value)}
            >
              {directory.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({ORG_TYPE_META[org.type].label})
                </option>
              ))}
            </Select>
          )}
          <Input
            id="tr-loc"
            label="Dispatch Location"
            placeholder="Pune Dispatch Bay"
            value={trLocation}
            onChange={(e) => setTrLocation(e.target.value)}
          />
          <Textarea
            id="tr-note"
            label="Transfer Note"
            placeholder="Seal number, vehicle, cold-chain target…"
            value={trNote}
            onChange={(e) => setTrNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTransferOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!toOrgId} loading={trBusy}>
              Send Transfer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Record Milestone */}
      <Modal
        open={milestoneOpen}
        onClose={() => setMilestoneOpen(false)}
        title="Record Handling Milestone"
        description="Append an immutable custody event without transferring ownership."
      >
        <form onSubmit={(e) => void handleMilestone(e)} className="space-y-4">
          {msError && <ErrorBanner message={msError} />}
          <Select
            id="ms-type"
            label="Event Type"
            value={msType}
            onChange={(e) => setMsType(e.target.value as MilestoneType)}
          >
            <option value="SHIPPED">Shipped</option>
            <option value="RECEIVED">Received</option>
            <option value="STORED">Stored</option>
            <option value="LISTED_FOR_SALE">Listed for Sale</option>
          </Select>
          <Input
            id="ms-loc"
            label="Location"
            placeholder="Cold room B2"
            value={msLocation}
            onChange={(e) => setMsLocation(e.target.value)}
          />
          <Textarea
            id="ms-note"
            label="Note"
            placeholder="Temperature check passed at 4°C"
            value={msNote}
            onChange={(e) => setMsNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setMilestoneOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={msBusy}>
              Record Event
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Mark SOLD */}
      <Modal
        open={sellOpen}
        onClose={() => setSellOpen(false)}
        title="Mark Batch Sold to Customer"
        description="This transitions the batch to terminal SOLD status (actor label: CUSTOMER)."
      >
        <form onSubmit={(e) => void handleSell(e)} className="space-y-4">
          <Input
            id="sell-loc"
            label="Retail Location"
            placeholder="CareFirst Pharmacy, Bandra"
            value={sellLocation}
            onChange={(e) => setSellLocation(e.target.value)}
          />
          <Textarea
            id="sell-note"
            label="Note"
            placeholder="Counter sale completed"
            value={sellNote}
            onChange={(e) => setSellNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSellOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" loading={sellBusy}>
              Confirm Sold
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Admin Recall */}
      <Modal
        open={recallOpen}
        onClose={() => setRecallOpen(false)}
        title="Recall Batch"
        description="Terminal action: locks the batch from custody transfers and immediately revokes all active QR codes."
      >
        <form onSubmit={(e) => void handleRecall(e)} className="space-y-4">
          {recallError && <ErrorBanner message={recallError} />}
          <Textarea
            id="recall-reason"
            label="Recall Reason"
            required
            placeholder="Describe safety or quality deviation (min 5 characters)…"
            value={recallReason}
            onChange={(e) => setRecallReason(e.target.value)}
          />
          <Input
            id="recall-loc"
            label="Source Desk / Location"
            placeholder="Regulatory QA Desk"
            value={recallLocation}
            onChange={(e) => setRecallLocation(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRecallOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={recallBusy}>
              Confirm Recall
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
