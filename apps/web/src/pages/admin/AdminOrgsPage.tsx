import {
  ORG_STATUSES,
  ORG_TYPES,
  type OrgStatus,
  type OrgType,
} from '@supply-chain/contracts';
import { Building2, CheckCircle2, Clock, Eye, ShieldBan, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  OrgStatusBadge,
  OrgTypeBadge,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type OrganizationRecord, type Paginated } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatCountry, ORG_TYPE_META } from '@/lib/format';

export function AdminOrgsPage() {
  const { handleApiError } = useAuth();
  const { pushToast } = useToast();
  const [params] = useSearchParams();

  const [data, setData] = useState<Paginated<OrganizationRecord> | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrgStatus | ''>(
    (params.get('status') as OrgStatus | null) ?? '',
  );
  const [typeFilter, setTypeFilter] = useState<OrgType | ''>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOrg, setModalOrg] = useState<{
    org: OrganizationRecord;
    nextStatus: OrgStatus;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await api.organizations.list({
        page,
        limit: Math.min(100, limit),
        sort: '-createdAt',
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
      })) as Paginated<OrganizationRecord>;
      setData(res);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, limit, page, statusFilter, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async () => {
    if (!modalOrg) return;
    setBusy(true);
    try {
      await api.organizations.updateStatus(modalOrg.org.id, {
        status: modalOrg.nextStatus,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      pushToast({
        tone: modalOrg.nextStatus === 'SUSPENDED' ? 'warning' : 'success',
        title: `Organization set to ${modalOrg.nextStatus}`,
        description: modalOrg.org.name,
      });
      setModalOrg(null);
      setReason('');
      await load();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({
        tone: 'error',
        title: 'Status update failed',
        description: getErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-4-retailer.jpg"
        scrim="from-slate-950/92 via-slate-900/80 to-indigo-950/65"
        eyebrow="Administration"
        icon={<Building2 className="h-3.5 w-3.5" />}
        title="Organizations & Approval Queue"
        description="Approve pending partners, suspend non-compliant accounts, and manage embedded member users."
      />

      {/* Ecosystem KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Approved Partners"
          value={data?.data.filter((o) => o.status === 'APPROVED').length ?? 0}
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          iconBg="bg-emerald-600 text-white"
          accentBar="border-t-emerald-600"
        />
        <KpiCard
          label="Pending Review"
          value={data?.data.filter((o) => o.status === 'PENDING').length ?? 0}
          icon={<Clock className="h-4.5 w-4.5" />}
          iconBg="bg-amber-500 text-white"
          accentBar="border-t-amber-500"
        />
        <KpiCard
          label="Suspended"
          value={data?.data.filter((o) => o.status === 'SUSPENDED').length ?? 0}
          icon={<ShieldBan className="h-4.5 w-4.5" />}
          iconBg="bg-red-600 text-white"
          accentBar="border-t-red-600"
        />
        <KpiCard
          label="Member Accounts"
          value={data?.data.reduce((sum, o) => sum + (o._count?.users ?? 0), 0) ?? 0}
          icon={<Users className="h-4.5 w-4.5" />}
          iconBg="bg-indigo-600 text-white"
          accentBar="border-t-indigo-600"
        />
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="w-52 shrink-0">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as OrgStatus | '');
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            {ORG_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-52 shrink-0">
          <Select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as OrgType | '');
              setPage(1);
            }}
          >
            <option value="">All Types</option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {ORG_TYPE_META[t].label}
              </option>
            ))}
          </Select>
        </div>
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
          <div className="overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Organization</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Country</th>
                  <th className="px-3 py-2.5">Counts</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((org) => (
                  <tr key={org.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 max-w-[200px]">
                      <p className="truncate text-xs font-semibold text-slate-900">{org.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{org.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <OrgTypeBadge type={org.type} />
                    </td>
                    <td className="px-3 py-3">
                      <OrgStatusBadge status={org.status} />
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatCountry(org.country)}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {org._count
                        ? `${org._count.users}u · ${org._count.heldBatches}b`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {org.status !== 'APPROVED' && (
                          <Button
                            size="sm"
                            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setReason('');
                              setModalOrg({ org, nextStatus: 'APPROVED' });
                            }}
                          >
                            Approve
                          </Button>
                        )}
                        {org.status !== 'SUSPENDED' && (
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<ShieldBan className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setReason('');
                              setModalOrg({ org, nextStatus: 'SUSPENDED' });
                            }}
                          >
                            Suspend
                          </Button>
                        )}
                        <Link
                          to={`/admin/organizations/${org.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Users
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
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
          icon={<Building2 className="h-6 w-6" />}
          title={
            statusFilter === 'PENDING'
              ? 'No organizations waiting for approval.'
              : 'No organizations match this filter.'
          }
          action={
            statusFilter || typeFilter ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setStatusFilter('');
                  setTypeFilter('');
                  setPage(1);
                }}
              >
                View all organizations
              </Button>
            ) : undefined
          }
        />
      )}

      <Modal
        open={Boolean(modalOrg)}
        onClose={() => setModalOrg(null)}
        title={
          modalOrg?.nextStatus === 'SUSPENDED'
            ? `Suspend ${modalOrg.org.name}?`
            : `Approve ${modalOrg?.org.name ?? ''}?`
        }
        description={
          modalOrg?.nextStatus === 'SUSPENDED'
            ? 'All active refresh tokens for members of this organization will be revoked immediately.'
            : 'Approving immediately unlocks business routes for members of this organization.'
        }
      >
        <div className="space-y-4">
          <Textarea
            id="org-status-reason"
            label="Audit Reason (Optional)"
            placeholder={
              modalOrg?.nextStatus === 'SUSPENDED'
                ? 'Compliance review pending…'
                : 'KYB documents verified'
            }
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOrg(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={modalOrg?.nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}
              loading={busy}
              onClick={() => void handleStatusChange()}
            >
              Confirm {modalOrg?.nextStatus}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
