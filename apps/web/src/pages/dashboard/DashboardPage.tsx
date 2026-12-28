import {
  ArrowRight,
  Boxes,
  Building2,
  ClipboardList,
  Inbox,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import {
  Badge,
  Card,
  PageHeader,
  Skeleton,
  StageBadge,
  StatusPill,
  TransferStatusBadge,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  api,
  type BatchRecord,
  type HealthReadyResponse,
  type OrganizationRecord,
  type Paginated,
  type ProductRecord,
  type TransferRecord,
} from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatDate, formatRelativeTime } from '@/lib/format';

export function DashboardPage() {
  const { user, handleApiError } = useAuth();
  const [batches, setBatches] = useState<Paginated<BatchRecord> | null>(null);
  const [productsCount, setProductsCount] = useState<number>(0);
  const [incoming, setIncoming] = useState<Paginated<TransferRecord> | null>(null);
  const [pendingOrgs, setPendingOrgs] = useState<number | null>(null);
  const [health, setHealth] = useState<HealthReadyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === 'ADMIN';
  const isManufacturer = user?.role === 'MANUFACTURER';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [batchRes, prodRes] = await Promise.all([
        api.batches.list({ page: 1, limit: 5, sort: '-updatedAt' }) as Promise<
          Paginated<BatchRecord>
        >,
        api.products.list({ page: 1, limit: 1 }) as Promise<Paginated<ProductRecord>>,
      ]);
      setBatches(batchRes);
      setProductsCount(prodRes.meta.total);

      if (!isManufacturer && !isAdmin) {
        const incRes = (await api.custody.listTransfers({
          incoming: true,
          status: 'PENDING',
          page: 1,
          limit: 5,
        })) as Paginated<TransferRecord>;
        setIncoming(incRes);
      }

      if (isAdmin) {
        const [orgsRes, readyRes] = await Promise.all([
          api.organizations.list({ status: 'PENDING', page: 1, limit: 1 }) as Promise<
            Paginated<OrganizationRecord>
          >,
          api.health.ready().catch(() => null) as Promise<HealthReadyResponse | null>,
        ]);
        setPendingOrgs(orgsRes.meta.total);
        setHealth(readyRes);
      }
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, isAdmin, isManufacturer]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = batches?.data.filter((b) => b.status === 'ACTIVE').length ?? 0;
  const inTransitCount = batches?.data.filter((b) => b.status === 'IN_TRANSIT').length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user?.organization ? user.organization.name : 'Administration'}
        title={`Welcome back, ${user?.fullName.split(' ')[0] ?? 'Partner'}`}
        description={
          isAdmin
            ? 'Review partner approvals, monitor Merkle root anchors, and audit supply-chain activity.'
            : isManufacturer
              ? 'Register products, create genesis batches, and dispatch custody transfers with signed QR codes.'
              : 'Review incoming custody handoffs, log handling milestones, and verify batch provenance.'
        }
        actions={
          <>
            {isManufacturer && (
              <>
                <Link
                  to="/products/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                  New Product
                </Link>
                <Link
                  to="/batches/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
                >
                  <Plus className="h-4 w-4" />
                  Create Batch
                </Link>
              </>
            )}
            {isAdmin && (
              <Link
                to="/admin/organizations"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
              >
                <Building2 className="h-4 w-4" />
                Review Organizations
              </Link>
            )}
            <Link
              to="/verify"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <QrCode className="h-4 w-4" />
              Public Check
            </Link>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Products</span>
            <Package className="h-4 w-4 text-brand-600" />
          </div>
          {loading ? (
            <Skeleton className="mt-3 h-8 w-16" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-slate-900">{productsCount}</p>
          )}
          <Link to="/products" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            View catalog <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Tracked Batches</span>
            <Boxes className="h-4 w-4 text-emerald-600" />
          </div>
          {loading ? (
            <Skeleton className="mt-3 h-8 w-16" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-slate-900">{batches?.meta.total ?? 0}</p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {activeCount} active · {inTransitCount} in transit (recent)
          </p>
        </Card>

        {!isManufacturer && !isAdmin && (
          <Card className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">Incoming Pending</span>
              <Inbox className="h-4 w-4 text-amber-600" />
            </div>
            {loading ? (
              <Skeleton className="mt-3 h-8 w-16" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-slate-900">{incoming?.meta.total ?? 0}</p>
            )}
            <Link
              to="/transfers?tab=incoming"
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
            >
              Open inbox <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        )}

        {isManufacturer && (
          <Card className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">Outbound Custody</span>
              <Truck className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-900">Linear Chain</p>
            <Link
              to="/transfers"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
            >
              Manage transfers <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        )}

        {isAdmin && (
          <Card className="p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium uppercase tracking-wider">Pending Approvals</span>
              <Building2 className="h-4 w-4 text-amber-600" />
            </div>
            {loading ? (
              <Skeleton className="mt-3 h-8 w-16" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-slate-900">{pendingOrgs ?? 0}</p>
            )}
            <Link
              to="/admin/organizations?status=PENDING"
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
            >
              Review queue <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        )}

        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">
              {isAdmin ? 'System Health' : 'Integrity Layer'}
            </span>
            <ShieldCheck className="h-4 w-4 text-brand-600" />
          </div>
          {isAdmin && health ? (
            <div className="mt-2 space-y-1.5">
              <Badge
                className={
                  health.status === 'ready'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }
              >
                DB: {health.database.toUpperCase()}
              </Badge>
              <p className="text-[11px] text-slate-500">
                Chain: <span className="font-mono">{health.chainMode}</span> · Mode:{' '}
                <span className="font-mono">{health.workflowMode}</span>
              </p>
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm font-semibold text-slate-900">SHA-256 + Merkle</p>
              <Link
                to={isAdmin ? '/admin/oversight' : '/batches'}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
              >
                {isAdmin ? 'View anchors' : 'Verify batches'} <ArrowRight className="h-3 w-3" />
              </Link>
            </>
          )}
        </Card>
      </div>

      {/* Pending Incoming Preview */}
      {!isManufacturer && !isAdmin && (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Inbox className="h-4.5 w-4.5 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">Incoming Custody Transfers</h2>
            </div>
            <Link to="/transfers?tab=incoming" className="text-xs font-medium text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : incoming && incoming.data.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {incoming.data.map((tr) => (
                <div key={tr.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {tr.batch?.batchNumber ?? tr.batchId.slice(0, 8)}
                      {tr.batch?.product?.name && (
                        <span className="ml-2 font-normal text-slate-600">
                          {tr.batch.product.name}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      Expires {formatRelativeTime(tr.expiresAt)}
                      {tr.note ? ` · ${tr.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <TransferStatusBadge status={tr.status} />
                    <Link
                      to="/transfers?tab=incoming"
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Review →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No incoming transfers right now. You&apos;re all caught up.
            </p>
          )}
        </Card>
      )}

      {/* Recent Batches */}
      <Card>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4.5 w-4.5 text-brand-600" />
            <h2 className="text-sm font-semibold text-slate-900">Recent Batches</h2>
          </div>
          <Link to="/batches" className="text-xs font-medium text-brand-700 hover:underline">
            View all batches
          </Link>
        </div>
        {loading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : batches && batches.data.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Batch</th>
                  <th className="px-5 py-2.5">Product</th>
                  <th className="px-5 py-2.5">Stage</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5">Expiry</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.data.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900">
                      {batch.batchNumber}
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      {batch.product?.name ?? '—'}
                    </td>
                    <td className="px-5 py-3">
                      <StageBadge stage={batch.stage} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill status={batch.status} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {formatDate(batch.expiryDate)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/batches/${batch.id}`}
                        className="text-xs font-semibold text-brand-700 hover:underline"
                      >
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No batches tracked yet.
          </p>
        )}
      </Card>
    </div>
  );
}
