import { BATCH_STATUSES, type BatchStatus } from '@supply-chain/contracts';
import { AlertOctagon, Boxes, CheckCircle2, Plus, Search, ShoppingBag, Truck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Card,
  EmptyState,
  Input,
  Pagination,
  Skeleton,
  StageBadge,
  StatusPill,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, type BatchRecord, type Paginated } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { BATCH_STATUS_META, formatDate, isExpired, isExpiringSoon } from '@/lib/format';
import { resolveProductImage } from '@/lib/product-images';

export function BatchesListPage() {
  const { user, handleApiError } = useAuth();
  const isManufacturer = user?.role === 'MANUFACTURER';

  const [data, setData] = useState<Paginated<BatchRecord> | null>(null);
  const [status, setStatus] = useState<BatchStatus | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await api.batches.list({
        page,
        limit: Math.min(100, limit),
        sort: '-updatedAt',
        ...(status ? { status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      })) as Paginated<BatchRecord>;
      setData(res);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, limit, page, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasFilters = Boolean(status || search.trim());

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-3-warehouse.jpg"
        scrim="from-slate-950/92 via-emerald-950/76 to-teal-950/60"
        eyebrow="Custody"
        icon={<Boxes className="h-3.5 w-3.5" />}
        title="Batches"
        description={
          isManufacturer
            ? 'Track batches created by your manufacturing plant across the supply chain.'
            : user?.role === 'ADMIN'
              ? 'Full oversight of every batch across all partner organizations.'
              : 'Batches currently held or previously handled by your organization.'
        }
        actions={
          isManufacturer ? (
            <Link
              to="/batches/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
              Create Batch
            </Link>
          ) : undefined
        }
      />

      {/* Mini Status Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Active"
          value={data?.data.filter((b) => b.status === 'ACTIVE').length ?? 0}
          sublabel="On this view"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          iconBg="bg-emerald-600 text-white"
          accentBar="border-t-emerald-600"
        />
        <KpiCard
          label="In Transit"
          value={data?.data.filter((b) => b.status === 'IN_TRANSIT').length ?? 0}
          sublabel="Pending handoff"
          icon={<Truck className="h-4.5 w-4.5" />}
          iconBg="bg-amber-500 text-white"
          accentBar="border-t-amber-500"
        />
        <KpiCard
          label="Sold"
          value={data?.data.filter((b) => b.status === 'SOLD').length ?? 0}
          sublabel="Terminal consumer"
          icon={<ShoppingBag className="h-4.5 w-4.5" />}
          iconBg="bg-blue-600 text-white"
          accentBar="border-t-blue-600"
        />
        <KpiCard
          label="Recalled"
          value={data?.data.filter((b) => b.status === 'RECALLED').length ?? 0}
          sublabel="QRs locked/revoked"
          icon={<AlertOctagon className="h-4.5 w-4.5" />}
          iconBg="bg-red-600 text-white"
          accentBar="border-t-red-600"
        />
      </div>

      {/* Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStatus('');
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              status === ''
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            All Statuses
          </button>
          {BATCH_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatus(st);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                status === st
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {BATCH_STATUS_META[st].label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <Input
            aria-label="Search batches"
            placeholder="Search by batch number…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <Card className="p-5 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </Card>
      ) : data && data.data.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Batch &amp; Product</th>
                  <th className="px-3 py-2.5">Current Holder</th>
                  <th className="px-3 py-2.5">Stage &amp; Status</th>
                  <th className="px-3 py-2.5">Expiry</th>
                  <th className="px-3 py-2.5 text-center">Scans</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((batch) => {
                  const expired = isExpired(batch.expiryDate);
                  const soon = !expired && isExpiringSoon(batch.expiryDate);
                  const qr = batch.qrTokens?.[0];
                  return (
                    <tr
                      key={batch.id}
                      className={`hover:bg-slate-50/80 ${
                        batch.status === 'RECALLED' ? 'bg-red-50/35' : ''
                      }`}
                    >
                      <td className="px-4 py-3 max-w-[260px]">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={resolveProductImage({ productCode: batch.product?.productCode }).src}
                            alt={batch.product?.name ?? batch.batchNumber}
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/batches/${batch.id}`}
                              className="font-mono text-xs font-semibold text-slate-900 hover:text-brand-700 hover:underline whitespace-nowrap"
                            >
                              {batch.batchNumber}
                            </Link>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {batch.product?.name ?? '—'}
                              {batch.product?.productCode ? ` · ${batch.product.productCode}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-[175px]">
                        <p className="truncate font-medium text-slate-800">
                          {batch.currentHolder?.name ?? '—'}
                        </p>
                        {batch.currentHolder?.type && (
                          <p className="text-[11px] text-slate-500 capitalize">
                            {batch.currentHolder.type.toLowerCase()}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill status={batch.status} className="text-[11px] px-2 py-0.5" />
                          {batch.stage !== batch.status && (
                            <StageBadge stage={batch.stage} className="text-[11px] px-1.5 py-0.5" />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={
                            expired
                              ? 'font-semibold text-red-700'
                              : soon
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {formatDate(batch.expiryDate)}
                        </span>
                        {expired && (
                          <span className="ml-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                            Expired
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-medium text-slate-700">
                        {qr ? qr.scanCount : 0}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/batches/${batch.id}`}
                          className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-brand-700 hover:border-brand-300 hover:bg-brand-50"
                        >
                          Manage →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
          icon={<Boxes className="h-6 w-6" />}
          title={
            hasFilters
              ? 'No batches match your selected filters.'
              : 'No batches tracked yet.'
          }
          description={
            hasFilters
              ? 'Adjust or clear your filters to view other batches.'
              : isManufacturer
                ? 'Create your first batch to generate a genesis custody hash and signed QR code.'
                : 'Batches appear once transferred to your organization.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setStatus('');
                  setSearch('');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear filters
              </button>
            ) : isManufacturer ? (
              <Link
                to="/batches/new"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                Create batch
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
