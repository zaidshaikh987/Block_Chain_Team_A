import { ERROR_CODES, TRANSFER_STATUSES, type TransferStatus } from '@supply-chain/contracts';
import { ArrowLeftRight, ArrowRight, Ban, Check, CheckCircle2, ClockAlert, Inbox, X, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Skeleton,
  TransferStatusBadge,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  api,
  type DirectoryOrg,
  type OrganizationRecord,
  type Paginated,
  type TransferRecord,
} from '@/lib/api';
import { getErrorCode, getErrorMessage } from '@/lib/errors';
import { formatDateTime, formatRelativeTime, isExpired, truncateHash } from '@/lib/format';

type ActionKind = 'accept' | 'reject' | 'cancel';

export function TransfersPage() {
  const { user, handleApiError } = useAuth();
  const { pushToast } = useToast();
  const [params, setParams] = useSearchParams();

  const isManufacturer = user?.role === 'MANUFACTURER';
  const isAdmin = user?.role === 'ADMIN';
  // Per docs/frontend/05: MANUFACTURER & ADMIN never see incoming accept queue.
  const canSeeIncoming = !isManufacturer && !isAdmin;
  const tab = canSeeIncoming
    ? params.get('tab') === 'all'
      ? 'all'
      : 'incoming'
    : 'all';

  const [data, setData] = useState<Paginated<TransferRecord> | null>(null);
  const [orgNames, setOrgNames] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<TransferStatus | ''>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<{ transfer: TransferRecord; kind: ActionKind } | null>(
    null,
  );
  const [note, setNote] = useState('');
  const [locationText, setLocationText] = useState('');
  const [busy, setBusy] = useState(false);

  // DIV-10 workaround: resolve org names from directory (or admin org list)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (isAdmin) {
          const res = (await api.organizations.list({ page: 1, limit: 100 })) as Paginated<OrganizationRecord>;
          if (!active) return;
          const map: Record<string, string> = {};
          for (const o of res.data) map[o.id] = o.name;
          setOrgNames(map);
        } else {
          const res = (await api.organizations.directory()) as { data: DirectoryOrg[] };
          if (!active) return;
          const map: Record<string, string> = {};
          for (const o of res.data) map[o.id] = o.name;
          setOrgNames(map);
        }
      } catch {
        // Fallback to truncated UUIDs silently if lookup unavailable.
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await api.custody.listTransfers({
        page,
        limit: Math.min(100, limit),
        ...(tab === 'incoming' ? { incoming: true } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      })) as Paginated<TransferRecord>;
      setData(res);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, limit, page, statusFilter, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolveOrgLabel = (orgId: string) =>
    orgNames[orgId] ?? (orgId === user?.organizationId ? user.organization?.name ?? orgId : truncateHash(orgId, 8, 4));

  const submitAction = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const body = {
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(locationText.trim() ? { locationText: locationText.trim() } : {}),
      };
      if (selected.kind === 'accept') {
        await api.custody.acceptTransfer(selected.transfer.id, body);
        pushToast({ tone: 'success', title: 'Transfer accepted', description: 'Custody transferred to your organization.' });
      } else if (selected.kind === 'reject') {
        await api.custody.rejectTransfer(selected.transfer.id, body);
        pushToast({ tone: 'info', title: 'Transfer rejected', description: 'Batch returned to sender.' });
      } else {
        await api.custody.cancelTransfer(selected.transfer.id, body);
        pushToast({ tone: 'info', title: 'Transfer cancelled' });
      }
      setSelected(null);
      setNote('');
      setLocationText('');
      await load();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const code = getErrorCode(err);
      if (code === ERROR_CODES.TRANSFER_EXPIRED) {
        pushToast({
          tone: 'warning',
          title: 'Transfer expired (410)',
          description: getErrorMessage(err),
        });
      } else {
        pushToast({
          tone: 'error',
          title: `Could not ${selected.kind} transfer`,
          description: getErrorMessage(err),
        });
      }
      setSelected(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-2-distributor.jpg"
        scrim="from-amber-950/92 via-slate-900/78 to-slate-950/65"
        eyebrow="Custody Handoffs"
        icon={<ArrowLeftRight className="h-3.5 w-3.5" />}
        title={tab === 'incoming' ? 'Incoming Transfers' : isAdmin ? 'All Transfers' : 'Transfers'}
        description={
          tab === 'incoming'
            ? 'Accept or reject custody handoffs addressed to your organization. Expiry is enforced live at accept time.'
            : 'Track transfer history, SLA expiry windows, and pending outbound custody handoffs.'
        }
        actions={
          <Link
            to="/batches"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/25 bg-black/35 px-4 text-sm font-medium text-white backdrop-blur-sm hover:bg-black/55"
          >
            View Batches →
          </Link>
        }
      />

      {canSeeIncoming && (
        <div className="flex gap-1 border-b border-slate-200">
          <button
            type="button"
            onClick={() => {
              setParams({ tab: 'incoming' });
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'incoming'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="h-4 w-4" />
            Incoming Inbox
          </button>
          <button
            type="button"
            onClick={() => {
              setParams({ tab: 'all' });
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'all'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" />
            All / Outgoing
          </button>
        </div>
      )}

      {/* Queue Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Pending"
          value={data?.data.filter((t) => t.status === 'PENDING').length ?? 0}
          icon={<Inbox className="h-4.5 w-4.5" />}
          iconBg="bg-amber-500 text-white"
          accentBar="border-t-amber-500"
        />
        <KpiCard
          label="Accepted"
          value={data?.data.filter((t) => t.status === 'ACCEPTED').length ?? 0}
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          iconBg="bg-emerald-600 text-white"
          accentBar="border-t-emerald-600"
        />
        <KpiCard
          label="Expired"
          value={data?.data.filter((t) => t.status === 'EXPIRED').length ?? 0}
          icon={<ClockAlert className="h-4.5 w-4.5" />}
          iconBg="bg-orange-500 text-white"
          accentBar="border-t-orange-500"
        />
        <KpiCard
          label="Rejected / Cancelled"
          value={
            data?.data.filter((t) => t.status === 'REJECTED' || t.status === 'CANCELLED').length ?? 0
          }
          icon={<XCircle className="h-4.5 w-4.5" />}
          iconBg="bg-rose-600 text-white"
          accentBar="border-t-rose-600"
        />
      </div>

      <Card className="flex flex-wrap items-center gap-2 p-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            statusFilter === ''
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          All
        </button>
        {TRANSFER_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setStatusFilter(st);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              statusFilter === st
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <Card className="p-5 space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </Card>
      ) : data && data.data.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            {data.data.map((tr) => {
              const pastExpiry = tr.status === 'PENDING' && isExpired(tr.expiresAt);
              const isTarget = Boolean(user?.organizationId && tr.toOrgId === user.organizationId);
              const isSender = Boolean(user?.organizationId && tr.fromOrgId === user.organizationId);

              const stripe = pastExpiry
                ? 'border-l-orange-500 bg-orange-50/40'
                : tr.status === 'PENDING'
                  ? 'border-l-amber-400'
                  : tr.status === 'ACCEPTED'
                    ? 'border-l-emerald-500'
                    : tr.status === 'REJECTED'
                      ? 'border-l-rose-500'
                      : tr.status === 'EXPIRED'
                        ? 'border-l-orange-400'
                        : 'border-l-slate-300';

              return (
                <div
                  key={tr.id}
                  className={`flex flex-col gap-3 border-l-4 p-5 transition-colors hover:bg-slate-50/60 sm:flex-row sm:items-center sm:justify-between ${stripe}`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/batches/${tr.batchId}`}
                        className="font-mono text-sm font-semibold text-brand-700 hover:underline"
                      >
                        {tr.batch?.batchNumber ?? truncateHash(tr.batchId, 8, 4)}
                      </Link>
                      {tr.batch?.product?.name && (
                        <span className="text-sm text-slate-700">{tr.batch.product.name}</span>
                      )}
                      <TransferStatusBadge status={tr.status} />
                      {pastExpiry && (
                        <span className="rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                          Past TTL (live 410)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-medium text-slate-800">
                        {resolveOrgLabel(tr.fromOrgId)}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="font-medium text-slate-800">
                        {resolveOrgLabel(tr.toOrgId)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>
                        Created {formatDateTime(tr.createdAt)} · Expires {formatRelativeTime(tr.expiresAt)}
                      </span>
                    </div>

                    {tr.note && <p className="text-xs text-slate-500 italic">&ldquo;{tr.note}&rdquo;</p>}

                    <div className="pt-0.5">
                      <Link
                        to={`/batches/${tr.batchId}?tab=timeline`}
                        className="text-[11px] font-medium text-brand-700 hover:underline"
                      >
                        Inspect batch &amp; custody timeline →
                      </Link>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {tr.status === 'PENDING' && isTarget && canSeeIncoming && (
                      <>
                        <Button
                          size="sm"
                          icon={<Check className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setNote('');
                            setLocationText('');
                            setSelected({ transfer: tr, kind: 'accept' });
                          }}
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<X className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setNote('');
                            setLocationText('');
                            setSelected({ transfer: tr, kind: 'reject' });
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {tr.status === 'PENDING' && isSender && !isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Ban className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setNote('');
                          setLocationText('');
                          setSelected({ transfer: tr, kind: 'cancel' });
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            total={data.meta.total}
            limit={data.meta.limit}
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </Card>
      ) : (
        <EmptyState
          icon={tab === 'incoming' ? <Inbox className="h-6 w-6" /> : <ArrowLeftRight className="h-6 w-6" />}
          title={
            tab === 'incoming'
              ? "No incoming transfers right now. You're all caught up."
              : 'No custody transfers recorded yet.'
          }
          action={
            <Link
              to="/batches"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              View batches
            </Link>
          }
        />
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected?.kind === 'accept'
            ? 'Accept Custody Transfer'
            : selected?.kind === 'reject'
              ? 'Reject Custody Transfer'
              : 'Cancel Outbound Transfer'
        }
        description={
          selected?.kind === 'accept'
            ? 'Accepting transfers custody to your organization and appends a TRANSFER_ACCEPTED event to the ledger.'
            : selected?.kind === 'reject'
              ? 'Rejecting returns the batch to the sender and logs TRANSFER_REJECTED.'
              : 'Cancelling returns the batch to ACTIVE status in your custody.'
        }
      >
        <div className="space-y-4">
          <Input
            id="res-loc"
            label="Location (Optional)"
            placeholder="Mumbai Logistics Hub"
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
          />
          <Input
            id="res-note"
            label="Note (Optional)"
            placeholder="Seal intact, temperature logged"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSelected(null)} disabled={busy}>
              Close
            </Button>
            <Button
              variant={selected?.kind === 'reject' ? 'danger' : 'primary'}
              loading={busy}
              onClick={() => void submitAction()}
            >
              {selected?.kind === 'accept'
                ? 'Confirm Accept'
                : selected?.kind === 'reject'
                  ? 'Confirm Reject'
                  : 'Confirm Cancel'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
