import type { Role } from '@supply-chain/contracts';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Boxes,
  Building2,
  ClipboardList,
  Eye,
  Factory,
  Inbox,
  Lock,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ColumnBarChart,
  DonutChart,
  ExpiryHealthCard,
  HorizontalBarChart,
  KpiCard,
} from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import {
  Badge,
  Card,
  Skeleton,
  StageBadge,
  StatusPill,
  TransferStatusBadge,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  computeAnchorColumnSeries,
  computeAnchorStats,
  computeBatchStatusSlices,
  computeExpiryBuckets,
  computeOrgStatusSlices,
  computeOrgTypeCounts,
  computeScansByBatch,
  computeStageDistribution,
  computeTotalScans,
  computeTotalUnits,
  computeTransferStatusSlices,
  pct,
} from '@/lib/analytics';
import {
  api,
  type AnchorRecord,
  type AuditLogRecord,
  type BatchRecord,
  type HealthReadyResponse,
  type OrganizationRecord,
  type Paginated,
  type ProductRecord,
  type TransferRecord,
} from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import {
  formatCountry,
  formatDate,
  formatRelativeTime,
  isExpired,
  ORG_TYPE_META,
} from '@/lib/format';
import { resolveProductImage } from '@/lib/product-images';

const ROLE_THEME: Record<
  Role,
  {
    image: string;
    scrim: string;
    pill: string;
    eyebrow: string;
    subtitle: string;
    icon: typeof Factory;
  }
> = {
  ADMIN: {
    image: '/carousel/stage-3-warehouse.jpg',
    scrim: 'from-slate-950/92 via-slate-900/78 to-teal-950/65',
    pill: 'bg-black/35 text-emerald-200 border-white/25',
    eyebrow: 'System Administration',
    subtitle: 'Monitor partner KYB approvals, Merkle root anchoring health, and global security audits.',
    icon: ShieldCheck,
  },
  MANUFACTURER: {
    image: '/carousel/stage-1-manufacturer.jpg',
    scrim: 'from-teal-950/92 via-brand-900/75 to-slate-950/55',
    pill: 'bg-black/35 text-emerald-200 border-white/25',
    eyebrow: 'Manufacturing Origin',
    subtitle: 'Register SKUs, mint genesis custody hashes, monitor QR scans, and dispatch outbound batches.',
    icon: Factory,
  },
  DISTRIBUTOR: {
    image: '/carousel/stage-2-distributor.jpg',
    scrim: 'from-amber-950/92 via-slate-900/72 to-amber-900/55',
    pill: 'bg-black/35 text-amber-200 border-white/25',
    eyebrow: 'Distribution Transit',
    subtitle: 'Accept incoming manufacturer dispatches, verify SLA windows, and route stock to warehouses.',
    icon: Truck,
  },
  WAREHOUSE: {
    image: '/carousel/stage-3-warehouse.jpg',
    scrim: 'from-slate-950/92 via-indigo-950/78 to-slate-900/55',
    pill: 'bg-black/35 text-indigo-200 border-white/25',
    eyebrow: 'Warehouse & Cold-Chain',
    subtitle: 'Receive custody handoffs, log storage milestones, monitor expiry horizons, and dispatch to retail.',
    icon: Warehouse,
  },
  RETAILER: {
    image: '/carousel/stage-4-retailer.jpg',
    scrim: 'from-slate-950/92 via-sky-950/75 to-slate-900/55',
    pill: 'bg-black/35 text-sky-200 border-white/25',
    eyebrow: 'Retail Point-of-Sale',
    subtitle: 'Accept verified deliveries, monitor shelf-life health, track customer QR scans, and mark batches sold.',
    icon: Store,
  },
};

const STATUS_BORDER_STRIPE: Record<BatchRecord['status'], string> = {
  ACTIVE: 'border-l-emerald-500',
  IN_TRANSIT: 'border-l-amber-500',
  SOLD: 'border-l-blue-600',
  RECALLED: 'border-l-red-600',
};

export function DashboardPage() {
  const { user, handleApiError } = useAuth();

  const [batchesRes, setBatchesRes] = useState<Paginated<BatchRecord> | null>(null);
  const [productsCount, setProductsCount] = useState<number>(0);
  const [transfersRes, setTransfersRes] = useState<Paginated<TransferRecord> | null>(null);
  const [incomingPending, setIncomingPending] = useState<TransferRecord[]>([]);
  const [orgsRes, setOrgsRes] = useState<Paginated<OrganizationRecord> | null>(null);
  const [anchorsRes, setAnchorsRes] = useState<Paginated<AnchorRecord> | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [health, setHealth] = useState<HealthReadyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const role: Role = user?.role ?? 'MANUFACTURER';
  const isAdmin = role === 'ADMIN';
  const isManufacturer = role === 'MANUFACTURER';
  const isRetailer = role === 'RETAILER';
  const theme = ROLE_THEME[role];
  const HeroIcon = theme.icon;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, pRes, tRes] = await Promise.all([
        api.batches.list({ page: 1, limit: 100, sort: '-updatedAt' }) as Promise<
          Paginated<BatchRecord>
        >,
        api.products.list({ page: 1, limit: 1 }) as Promise<Paginated<ProductRecord>>,
        api.custody.listTransfers({ page: 1, limit: 100 }) as Promise<Paginated<TransferRecord>>,
      ]);
      setBatchesRes(bRes);
      setProductsCount(pRes.meta.total);
      setTransfersRes(tRes);

      if (!isManufacturer && !isAdmin) {
        const inc = (await api.custody.listTransfers({
          incoming: true,
          status: 'PENDING',
          page: 1,
          limit: 5,
        })) as Paginated<TransferRecord>;
        setIncomingPending(inc.data);
      }

      if (isAdmin) {
        const [oRes, aRes, logRes, readyRes] = await Promise.all([
          api.organizations.list({ page: 1, limit: 100 }) as Promise<Paginated<OrganizationRecord>>,
          api.organizations.anchors({ page: 1, limit: 20, sort: '-createdAt' }) as Promise<
            Paginated<AnchorRecord>
          >,
          api.organizations.auditLogs({ page: 1, limit: 6, sort: '-createdAt' }) as Promise<
            Paginated<AuditLogRecord>
          >,
          api.health.ready().catch(() => null) as Promise<HealthReadyResponse | null>,
        ]);
        setOrgsRes(oRes);
        setAnchorsRes(aRes);
        setAuditLogs(logRes.data);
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

  const batches = batchesRes?.data ?? [];
  const transfers = transfersRes?.data ?? [];
  const orgs = orgsRes?.data ?? [];
  const anchors = anchorsRes?.data ?? [];

  const statusSlices = computeBatchStatusSlices(batches);
  const stageSlices = computeStageDistribution(batches);
  const expiryBuckets = computeExpiryBuckets(batches);
  const totalScans = computeTotalScans(batches);
  const totalUnits = computeTotalUnits(batches);
  const scansByBatch = computeScansByBatch(batches, 6);
  const transferSlices = computeTransferStatusSlices(transfers);
  const orgSlices = computeOrgStatusSlices(orgs);
  const orgTypes = computeOrgTypeCounts(orgs);
  const anchorStats = computeAnchorStats(anchors);
  const anchorSeries = computeAnchorColumnSeries(anchors, 6);

  const activeCount = batches.filter((b) => b.status === 'ACTIVE').length;
  const soldCount = batches.filter((b) => b.status === 'SOLD').length;
  const recalledCount = batches.filter((b) => b.status === 'RECALLED').length;
  const pendingOrgs = orgs.filter((o) => o.status === 'PENDING');
  const pendingTransfersCount = transfers.filter((t) => t.status === 'PENDING').length;

  return (
    <div className="space-y-6">
      {/* Homepage-Matched Photographic Role Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950 shadow-lg shadow-slate-300/40">
        <img
          src={theme.image}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-r ${theme.scrim}`}
        />

        <div className="relative flex flex-col gap-5 p-6 text-white sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wider uppercase backdrop-blur-sm ${theme.pill}`}
              >
                <HeroIcon className="h-3.5 w-3.5" />
                {theme.eyebrow}
              </span>
              {user?.organization?.country && (
                <span className="rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                  {formatCountry(user.organization.country)}
                </span>
              )}
              {isAdmin && health && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm ${
                    health.status === 'ready'
                      ? 'border-emerald-300/40 bg-emerald-500/25 text-emerald-100'
                      : 'border-red-300/40 bg-red-500/25 text-red-100'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  DB {health.database.toUpperCase()} · {health.chainMode} · {health.workflowMode}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl drop-shadow-sm">
              Welcome back, {user?.fullName.split(' ')[0] ?? 'Partner'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-100/90">{theme.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isManufacturer && (
              <>
                <Link
                  to="/products/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/30 bg-black/35 px-4 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/55"
                >
                  <Plus className="h-4 w-4" />
                  New Product
                </Link>
                <Link
                  to="/batches/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-500"
                >
                  <Plus className="h-4 w-4" />
                  Create Batch
                </Link>
              </>
            )}
            {!isManufacturer && !isAdmin && (
              <Link
                to="/transfers?tab=incoming"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100"
              >
                <Inbox className="h-4 w-4" />
                Incoming Inbox
                {incomingPending.length > 0 && (
                  <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {incomingPending.length}
                  </span>
                )}
              </Link>
            )}
            {isAdmin && (
              <Link
                to="/admin/organizations?status=PENDING"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100"
              >
                <Building2 className="h-4 w-4" />
                Review Queue
                {pendingOrgs.length > 0 && (
                  <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {pendingOrgs.length}
                  </span>
                )}
              </Link>
            )}
            <Link
              to="/verify"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/30 bg-black/35 px-4 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/55"
            >
              <QrCode className="h-4 w-4" />
              Public Check
            </Link>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {/* KPI Cards — Solid Icon Tiles + Colored Top Borders */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tracked Batches"
          value={loading ? <Skeleton className="h-7 w-14" /> : (batchesRes?.meta.total ?? 0)}
          sublabel={`${totalUnits.toLocaleString()} total units across batches`}
          icon={<Boxes className="h-5 w-5" />}
          iconBg="bg-brand-600 text-white"
          accentBar="border-t-brand-600"
          ring={
            loading ? undefined : { percent: pct(activeCount, batches.length), color: '#10b981' }
          }
          footer={
            <Link to="/batches" className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
              {activeCount} active · {recalledCount} recalled <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />

        {isAdmin ? (
          <KpiCard
            label="Partner Organizations"
            value={loading ? <Skeleton className="h-7 w-14" /> : (orgsRes?.meta.total ?? 0)}
            sublabel={`${pendingOrgs.length} awaiting KYB approval`}
            icon={<Building2 className="h-5 w-5" />}
            iconBg="bg-amber-500 text-white"
            accentBar="border-t-amber-500"
            ring={
              loading
                ? undefined
                : {
                    percent: pct(orgs.filter((o) => o.status === 'APPROVED').length, orgs.length),
                    color: '#10b981',
                  }
            }
            footer={
              <Link to="/admin/organizations" className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline">
                Manage approvals <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
        ) : (
          <KpiCard
            label="Product Lines"
            value={loading ? <Skeleton className="h-7 w-14" /> : productsCount}
            sublabel={isManufacturer ? 'Registered under your plant' : 'Linked to handled batches'}
            icon={<Package className="h-5 w-5" />}
            iconBg="bg-teal-600 text-white"
            accentBar="border-t-teal-600"
            footer={
              <Link to="/products" className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline">
                Open catalog <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
        )}

        {isAdmin ? (
          <KpiCard
            label="Anchored Events"
            value={loading ? <Skeleton className="h-7 w-14" /> : anchorStats.totalEvents}
            sublabel={`${anchorStats.anchoredCount} ${anchorStats.anchoredCount === 1 ? 'root' : 'roots'} · ${anchorStats.failedCount} failed`}
            icon={<ShieldCheck className="h-5 w-5" />}
            iconBg="bg-emerald-600 text-white"
            accentBar="border-t-emerald-600"
            footer={
              <Link to="/admin/oversight" className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
                Inspect Merkle roots <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
        ) : isRetailer ? (
          <KpiCard
            label="Sold Through"
            value={loading ? <Skeleton className="h-7 w-14" /> : soldCount}
            sublabel="Terminal customer sales completed"
            icon={<ShoppingBag className="h-5 w-5" />}
            iconBg="bg-blue-600 text-white"
            accentBar="border-t-blue-600"
            ring={loading ? undefined : { percent: pct(soldCount, batches.length), color: '#2563eb' }}
            footer={
              <Link to="/batches" className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">
                View sold batches <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
        ) : (
          <KpiCard
            label={isManufacturer ? 'Pending Transfers' : 'Incoming Queue'}
            value={
              loading ? (
                <Skeleton className="h-7 w-14" />
              ) : isManufacturer ? (
                pendingTransfersCount
              ) : (
                incomingPending.length
              )
            }
            sublabel={`${transfersRes?.meta.total ?? 0} total recorded handoffs`}
            icon={<Inbox className="h-5 w-5" />}
            iconBg="bg-amber-500 text-white"
            accentBar="border-t-amber-500"
            footer={
              <Link
                to={isManufacturer ? '/transfers' : '/transfers?tab=incoming'}
                className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"
              >
                {isManufacturer ? 'Track dispatches' : 'Open inbox'} <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
        )}

        <KpiCard
          label="Customer QR Scans"
          value={loading ? <Skeleton className="h-7 w-14" /> : totalScans.toLocaleString()}
          sublabel={
            expiryBuckets.expired > 0
              ? `${expiryBuckets.expired} batch(es) past expiry`
              : 'All tracked shelf-lives current'
          }
          icon={<Eye className="h-5 w-5" />}
          iconBg={expiryBuckets.expired > 0 ? 'bg-red-600 text-white' : 'bg-sky-600 text-white'}
          accentBar={expiryBuckets.expired > 0 ? 'border-t-red-600' : 'border-t-sky-600'}
          footer={
            <Link to="/verify" className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
              Open QR verifier <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
      </div>

      {/* Analytics Visual Figures Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Batch Status Breakdown</h2>
              <p className="text-xs text-slate-500">
                Hover a slice or legend item to inspect status counts
              </p>
            </div>
            <Badge className="text-[11px]">{batches.length} tracked</Badge>
          </div>
          {loading ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <DonutChart slices={statusSlices} centerLabel="Batches" />
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Supply Chain Stage Funnel</h2>
              <p className="text-xs text-slate-500">Current physical custody stage across batches</p>
            </div>
            <Badge className="text-[11px]">Linear Flow</Badge>
          </div>
          {loading ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <HorizontalBarChart items={stageSlices} />
          )}
        </Card>

        {isAdmin ? (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Partner Ecosystem Status</h2>
                <p className="text-xs text-slate-500">KYB approval standing across registered orgs</p>
              </div>
              <Link to="/admin/organizations" className="text-xs font-semibold text-brand-700 hover:underline">
                Manage →
              </Link>
            </div>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <div className="space-y-4">
                <DonutChart slices={orgSlices} centerLabel="Orgs" />
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-4">
                  {(['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER'] as const).map((t) => (
                    <div key={t} className="rounded-lg bg-slate-50 px-2.5 py-2 text-center border border-slate-100">
                      <p className="text-base font-bold text-slate-900 tabular-nums">{orgTypes[t]}</p>
                      <p className="truncate text-[10px] font-medium text-slate-500">
                        {ORG_TYPE_META[t].label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ) : isManufacturer || isRetailer ? (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">QR Verification Scans by Batch</h2>
                <p className="text-xs text-slate-500">Consumer scan engagement across top batches</p>
              </div>
              <Badge className="border-brand-200 bg-brand-50 text-[11px] text-brand-700">
                {totalScans} total
              </Badge>
            </div>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <ColumnBarChart
                items={scansByBatch}
                emptyText="No public QR scans recorded yet — scan a batch label to populate analytics."
                unitLabel="scans"
              />
            )}
          </Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Transfer Pipeline by Status</h2>
                <p className="text-xs text-slate-500">Custody handoff throughput and SLA outcomes</p>
              </div>
              <Link to="/transfers" className="text-xs font-semibold text-brand-700 hover:underline">
                View all →
              </Link>
            </div>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <ColumnBarChart items={transferSlices} emptyText="No custody transfers recorded yet." />
            )}
          </Card>
        )}

        {isAdmin ? (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Merkle Anchoring Activity</h2>
                <p className="text-xs text-slate-500">
                  Events committed per anchor cycle (avg {anchorStats.avgEvents}/root)
                </p>
              </div>
              <Link to="/admin/oversight" className="text-xs font-semibold text-brand-700 hover:underline">
                Logs →
              </Link>
            </div>
            {loading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <ColumnBarChart
                items={anchorSeries}
                emptyText="No Merkle root anchors submitted yet."
                unitLabel="events"
              />
            )}
          </Card>
        ) : (
          <Card className="flex flex-col justify-between p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Shelf-Life &amp; Expiry Horizon</h2>
                <p className="text-xs text-slate-500">Batch expiration urgency windows</p>
              </div>
              {expiryBuckets.expired > 0 && (
                <Badge className="border-red-200 bg-red-50 text-red-700">
                  <AlertOctagon className="h-3 w-3" />
                  {expiryBuckets.expired} expired
                </Badge>
              )}
            </div>
            {loading ? (
              <Skeleton className="h-36 w-full" />
            ) : (
              <ExpiryHealthCard buckets={expiryBuckets} />
            )}
          </Card>
        )}
      </div>

      {/* Actionable Role Panels */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4.5 w-4.5 text-amber-600" />
                <h2 className="text-sm font-bold text-slate-900">Pending Approval Queue</h2>
              </div>
              <Link
                to="/admin/organizations?status=PENDING"
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Open queue →
              </Link>
            </div>
            {loading ? (
              <div className="p-5"><Skeleton className="h-14 w-full" /></div>
            ) : pendingOrgs.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {pendingOrgs.slice(0, 4).map((org) => (
                  <div key={org.id} className="flex items-center justify-between gap-3 border-l-4 border-l-amber-400 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{org.name}</p>
                      <p className="text-xs text-slate-500">
                        {ORG_TYPE_META[org.type].label} · {org.email}
                      </p>
                    </div>
                    <Link
                      to={`/admin/organizations/${org.id}`}
                      className="inline-flex h-8 shrink-0 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-brand-700 hover:border-brand-300 hover:bg-brand-50"
                    >
                      Review →
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No organizations waiting for approval.
              </p>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-4.5 w-4.5 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900">Recent Security Audit</h2>
              </div>
              <Link to="/admin/oversight" className="text-xs font-semibold text-brand-700 hover:underline">
                Full log →
              </Link>
            </div>
            {loading ? (
              <div className="p-5"><Skeleton className="h-20 w-full" /></div>
            ) : auditLogs.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs">
                    <div className="min-w-0 flex items-center gap-2">
                      <Badge className="shrink-0 font-mono text-[10px]">{log.action}</Badge>
                      <span className="truncate text-slate-700">
                        {log.user?.email ?? 'System / Anonymous'}
                      </span>
                    </div>
                    <span className="shrink-0 text-slate-400">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No recent audit events.</p>
            )}
          </Card>
        </div>
      )}

      {!isManufacturer && !isAdmin && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Inbox className="h-4.5 w-4.5 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-900">Action Required: Incoming Transfers</h2>
            </div>
            <Link to="/transfers?tab=incoming" className="text-xs font-semibold text-brand-700 hover:underline">
              View all →
            </Link>
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : incomingPending.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {incomingPending.map((tr) => {
                const past = isExpired(tr.expiresAt);
                return (
                  <div
                    key={tr.id}
                    className={`flex flex-wrap items-center justify-between gap-3 border-l-4 px-5 py-3.5 ${
                      past ? 'border-l-orange-500 bg-orange-50/40' : 'border-l-amber-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        <span className="font-mono">{tr.batch?.batchNumber ?? tr.batchId.slice(0, 8)}</span>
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
                        className="inline-flex h-8 items-center rounded-md bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700"
                      >
                        Review →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No incoming transfers right now. You&apos;re all caught up.
            </p>
          )}
        </Card>
      )}

      {/* Recent Batches */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4.5 w-4.5 text-brand-600" />
            <h2 className="text-sm font-bold text-slate-900">Recent Batches</h2>
          </div>
          <Link to="/batches" className="text-xs font-semibold text-brand-700 hover:underline">
            View all batches →
          </Link>
        </div>
        {loading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : batches.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {batches.slice(0, 6).map((batch) => {
              const exp = isExpired(batch.expiryDate);
              const scans = batch.qrTokens?.[0]?.scanCount ?? 0;
              return (
                <div
                  key={batch.id}
                  className={`flex flex-col gap-3 border-l-4 px-5 py-3.5 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between ${STATUS_BORDER_STRIPE[batch.status]}`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <img
                      src={resolveProductImage({ productCode: batch.product?.productCode }).src}
                      alt={batch.product?.name ?? batch.batchNumber}
                      className="hidden h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover sm:block"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/batches/${batch.id}`}
                          className="font-mono text-sm font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                        >
                          {batch.batchNumber}
                        </Link>
                        <StatusPill status={batch.status} className="px-2 py-0.5 text-[11px]" />
                        {batch.stage !== batch.status && (
                          <StageBadge stage={batch.stage} className="px-1.5 py-0.5 text-[11px]" />
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {batch.product?.name ?? 'Product'} · Holder:{' '}
                        <span className="font-medium text-slate-700">
                          {batch.currentHolder?.name ?? '—'}
                        </span>{' '}
                        · Exp:{' '}
                        <span className={exp ? 'font-semibold text-red-700' : 'text-slate-600'}>
                          {formatDate(batch.expiryDate)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
                      <Eye className="h-3 w-3" />
                      {scans}
                    </span>
                    <Link
                      to={`/batches/${batch.id}?tab=qr`}
                      title="Open QR Label"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      to={`/batches/${batch.id}`}
                      className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-brand-700 hover:border-brand-300 hover:bg-brand-50"
                    >
                      Open →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No batches tracked yet.</p>
        )}
      </Card>

      {/* Homepage-Matched High-Contrast Dark Integrity Strip */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-6 text-white shadow-md">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              icon: Lock,
              title: 'Append-Only Hash Chain',
              desc: 'Database triggers block event edits and deletes. Any change breaks SHA-256 chain verification.',
            },
            {
              icon: ShieldCheck,
              title: 'Merkle Root Anchoring',
              desc: 'Custody events aggregate deterministically into SHA-256 Merkle trees committed on-chain.',
            },
            {
              icon: QrCode,
              title: 'Zero-Login Public Verification',
              desc: 'End consumers scan batch QR codes directly with zero PII, UUIDs, or cookies exposed.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <h3 className="mt-3 text-sm font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
