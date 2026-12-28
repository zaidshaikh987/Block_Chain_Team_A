import {
  ANCHOR_STATUSES,
  AUDIT_ACTIONS,
  type AnchorStatus,
  type AuditAction,
} from '@supply-chain/contracts';
import { Anchor, AlertCircle, CheckCircle2, ClipboardList, Layers, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ColumnBarChart, KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  AnchorStatusBadge,
  Badge,
  Card,
  CopyButton,
  EmptyState,
  Pagination,
  Select,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { computeAnchorColumnSeries, computeAnchorStats } from '@/lib/analytics';
import { api, type AnchorRecord, type AuditLogRecord, type Paginated } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime, truncateHash } from '@/lib/format';

export function AdminOversightPage() {
  const { handleApiError } = useAuth();
  const [tab, setTab] = useState<'anchors' | 'audit'>('anchors');

  const [anchors, setAnchors] = useState<Paginated<AnchorRecord> | null>(null);
  const [anchorStatus, setAnchorStatus] = useState<AnchorStatus | ''>('');
  const [anchorPage, setAnchorPage] = useState(1);

  const [logs, setLogs] = useState<Paginated<AuditLogRecord> | null>(null);
  const [actionFilter, setActionFilter] = useState<AuditAction | ''>('');
  const [logPage, setLogPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'anchors') {
        const res = (await api.organizations.anchors({
          page: anchorPage,
          limit: 20,
          sort: '-createdAt',
          ...(anchorStatus ? { status: anchorStatus } : {}),
        })) as Paginated<AnchorRecord>;
        setAnchors(res);
      } else {
        const res = (await api.organizations.auditLogs({
          page: logPage,
          limit: 20,
          sort: '-createdAt',
          ...(actionFilter ? { action: actionFilter } : {}),
        })) as Paginated<AuditLogRecord>;
        setLogs(res);
      }
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, anchorPage, anchorStatus, handleApiError, logPage, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-3-warehouse.jpg"
        scrim="from-slate-950/92 via-slate-900/78 to-teal-950/65"
        eyebrow="Administration"
        icon={<ShieldCheck className="h-3.5 w-3.5" />}
        title="Oversight & Blockchain Anchors"
        description="Monitor Merkle root anchoring cycles and inspect immutable security audit logs."
      />

      <div className="flex gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('anchors')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === 'anchors'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Merkle Anchors
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === 'audit'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Audit Logs
        </button>
      </div>

      {tab === 'anchors' ? (
        <>
          {(() => {
            const aStats = computeAnchorStats(anchors?.data ?? []);
            const aSeries = computeAnchorColumnSeries(anchors?.data ?? [], 8);
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <KpiCard
                    label="Anchored Roots"
                    value={aStats.anchoredCount}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    iconBg="bg-emerald-600 text-white"
                    accentBar="border-t-emerald-600"
                  />
                  <KpiCard
                    label="Events Committed"
                    value={aStats.totalEvents}
                    icon={<ShieldCheck className="h-4.5 w-4.5" />}
                    iconBg="bg-brand-600 text-white"
                    accentBar="border-t-brand-600"
                  />
                  <KpiCard
                    label="Avg Events / Root"
                    value={aStats.avgEvents}
                    icon={<Layers className="h-4.5 w-4.5" />}
                    iconBg="bg-indigo-600 text-white"
                    accentBar="border-t-indigo-600"
                  />
                  <KpiCard
                    label="Failed Cycles"
                    value={aStats.failedCount}
                    icon={<AlertCircle className="h-4.5 w-4.5" />}
                    iconBg={aStats.failedCount > 0 ? 'bg-red-600 text-white' : 'bg-slate-600 text-white'}
                    accentBar={aStats.failedCount > 0 ? 'border-t-red-600' : 'border-t-slate-400'}
                  />
                </div>
                {aSeries.length > 0 && (
                  <Card className="p-5">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Events per Anchor Cycle
                    </h3>
                    <ColumnBarChart items={aSeries} unitLabel="events" />
                  </Card>
                )}
              </div>
            );
          })()}

          <Card className="p-4 flex items-center gap-3">
            <div className="w-52">
              <Select
                aria-label="Filter anchors by status"
                value={anchorStatus}
                onChange={(e) => {
                  setAnchorStatus(e.target.value as AnchorStatus | '');
                  setAnchorPage(1);
                }}
              >
                <option value="">All Anchor Statuses</option>
                {ANCHOR_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          {error && <ErrorBanner message={error} onRetry={() => void load()} />}

          {loading ? (
            <Card className="p-5 space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </Card>
          ) : anchors && anchors.data.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Merkle Root</th>
                      <th className="px-5 py-3">Events</th>
                      <th className="px-5 py-3">Chain / Block</th>
                      <th className="px-5 py-3">Tx Hash</th>
                      <th className="px-5 py-3">Attempts</th>
                      <th className="px-5 py-3">Anchored At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {anchors.data.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <AnchorStatusBadge status={a.status} />
                          {a.lastError && (
                            <p className="mt-1 max-w-xs truncate text-[11px] text-red-600" title={a.lastError}>
                              {a.lastError}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs">
                          <div className="flex items-center gap-1.5">
                            <span>{truncateHash(a.merkleRoot, 10, 6)}</span>
                            <CopyButton value={a.merkleRoot} compact />
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-900">
                          {a.eventCount}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {a.chainId} / {a.blockNumber ?? '—'}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs">
                          {a.txHash ? (
                            <div className="flex items-center gap-1.5">
                              <span>{truncateHash(a.txHash, 10, 6)}</span>
                              <CopyButton value={a.txHash} compact />
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{a.attempts}</td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(a.anchoredAt ?? a.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={anchors.meta.page}
                totalPages={anchors.meta.totalPages}
                total={anchors.meta.total}
                limit={anchors.meta.limit}
                onPageChange={setAnchorPage}
              />
            </Card>
          ) : (
            <EmptyState
              icon={<Anchor className="h-6 w-6" />}
              title="No Merkle roots have been anchored yet."
              description="Pending custody events are batched and submitted automatically on each anchor interval."
            />
          )}
        </>
      ) : (
        <>
          <Card className="p-4 flex items-center gap-3">
            <div className="w-56">
              <Select
                aria-label="Filter audit logs by action"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value as AuditAction | '');
                  setLogPage(1);
                }}
              >
                <option value="">All Audit Actions</option>
                {AUDIT_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          {error && <ErrorBanner message={error} onRetry={() => void load()} />}

          {loading ? (
            <Card className="p-5 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ) : logs && logs.data.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Timestamp</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Actor</th>
                      <th className="px-5 py-3">IP</th>
                      <th className="px-5 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.data.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-5 py-3">
                          <Badge className="font-mono text-[11px]">{log.action}</Badge>
                        </td>
                        <td className="px-5 py-3 text-xs">
                          {log.user ? (
                            <div>
                              <p className="font-semibold text-slate-900">{log.user.fullName}</p>
                              <p className="text-slate-500">{log.user.email}</p>
                            </div>
                          ) : (
                            <span className="text-slate-500">Anonymous / System</span>
                          )}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600">
                          {log.ip ?? '—'}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {log.metadata ? (
                            <code className="block max-w-xs truncate rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px]">
                              {JSON.stringify(log.metadata)}
                            </code>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={logs.meta.page}
                totalPages={logs.meta.totalPages}
                total={logs.meta.total}
                limit={logs.meta.limit}
                onPageChange={setLogPage}
              />
            </Card>
          ) : (
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title="No audit events match this filter."
              action={
                actionFilter ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActionFilter('');
                      setLogPage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          )}
        </>
      )}
    </div>
  );
}
