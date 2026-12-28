import { ORG_TYPES, ROLES, type Role } from '@supply-chain/contracts';
import { CheckCircle2, Search, ShieldCheck, UserX, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  OrgStatusBadge,
  Pagination,
  Select,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getInitials } from '@/lib/analytics';
import { api, type AdminUserRecord, type Paginated } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime, ORG_TYPE_META } from '@/lib/format';

export function AdminUsersPage() {
  const { user: currentAdmin, handleApiError } = useAuth();
  const { pushToast } = useToast();

  const [data, setData] = useState<Paginated<AdminUserRecord> | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await api.organizations.listUsers({
        page,
        limit: Math.min(100, limit),
        sort: '-createdAt',
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(activeFilter ? { isActive: activeFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      })) as Paginated<AdminUserRecord>;
      setData(res);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeFilter, handleApiError, limit, page, roleFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRoleChange = async (member: AdminUserRecord, role: Role) => {
    setBusyId(member.id);
    try {
      await api.organizations.updateUserRole(member.id, { role });
      pushToast({ tone: 'success', title: 'Role updated', description: `${member.fullName} → ${role}` });
      await load();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not update role', description: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (member: AdminUserRecord) => {
    setBusyId(member.id);
    try {
      await api.organizations.updateUserActive(member.id, { isActive: !member.isActive });
      pushToast({
        tone: member.isActive ? 'warning' : 'success',
        title: member.isActive ? 'User deactivated' : 'User reactivated',
        description: member.email,
      });
      await load();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not update account', description: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const users = data?.data ?? [];
  const activeCount = users.filter((u) => u.isActive).length;
  const disabledCount = users.filter((u) => !u.isActive).length;
  const adminCount = users.filter((u) => u.role === 'ADMIN').length;
  const hasFilters = Boolean(search.trim() || roleFilter || activeFilter);

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-3-warehouse.jpg"
        scrim="from-slate-950/92 via-slate-900/80 to-indigo-950/65"
        eyebrow="Administration"
        icon={<Users className="h-3.5 w-3.5" />}
        title="Users & Access Control"
        description="Search and manage every account across all organizations — including org-less system administrators."
        actions={
          <Link
            to="/admin/organizations"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/25 bg-black/35 px-4 text-sm font-medium text-white backdrop-blur-sm hover:bg-black/55"
          >
            Organizations →
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Total Users"
          value={data?.meta.total ?? 0}
          icon={<Users className="h-4.5 w-4.5" />}
          iconBg="bg-brand-600 text-white"
          accentBar="border-t-brand-600"
        />
        <KpiCard
          label="Active Accounts"
          value={activeCount}
          sublabel="On current view"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          iconBg="bg-emerald-600 text-white"
          accentBar="border-t-emerald-600"
        />
        <KpiCard
          label="Disabled"
          value={disabledCount}
          sublabel="Refresh tokens revoked"
          icon={<UserX className="h-4.5 w-4.5" />}
          iconBg={disabledCount > 0 ? 'bg-red-600 text-white' : 'bg-slate-600 text-white'}
          accentBar={disabledCount > 0 ? 'border-t-red-600' : 'border-t-slate-400'}
        />
        <KpiCard
          label="Administrators"
          value={adminCount}
          sublabel="Org-less global oversight"
          icon={<ShieldCheck className="h-4.5 w-4.5" />}
          iconBg="bg-indigo-600 text-white"
          accentBar="border-t-indigo-600"
        />
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search users"
              placeholder="Search by full name or email…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as Role | '');
              setPage(1);
            }}
          >
            <option value="">All Roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by account status"
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="">All Account States</option>
            <option value="true">Active Only</option>
            <option value="false">Disabled Only</option>
          </Select>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <Card className="p-5 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </Card>
      ) : users.length > 0 && data ? (
        <Card className="overflow-hidden border-t-4 border-t-brand-600">
          <div className="overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-3 py-2.5">Organization</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Last Login</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((member) => {
                  const isSelf = member.id === currentAdmin?.id;
                  const isBusy = busyId === member.id;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                            {getInitials(member.fullName)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{member.fullName}</p>
                            <p className="truncate text-[11px] text-slate-500">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-[200px]">
                        {member.organization ? (
                          <div className="space-y-1">
                            <Link
                              to={`/admin/organizations/${member.organization.id}`}
                              className="block truncate font-medium text-brand-700 hover:underline"
                            >
                              {member.organization.name}
                            </Link>
                            <OrgStatusBadge status={member.organization.status} />
                          </div>
                        ) : (
                          <Badge className="border-slate-900 bg-slate-900 text-white">
                            System Admin
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-3 w-44">
                        {member.role === 'ADMIN' || !member.organizationId ? (
                          <Badge className="font-mono text-[11px]">ADMIN</Badge>
                        ) : (
                          <Select
                            aria-label={`Role for ${member.email}`}
                            value={member.role}
                            disabled={isBusy}
                            onChange={(e) => void handleRoleChange(member, e.target.value as Role)}
                          >
                            {ORG_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {ORG_TYPE_META[t].label}
                              </option>
                            ))}
                          </Select>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          className={
                            member.isActive
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-red-200 bg-red-50 text-red-700'
                          }
                        >
                          {member.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                        {formatDateTime(member.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant={member.isActive ? 'danger' : 'outline'}
                          disabled={isSelf || isBusy}
                          loading={isBusy}
                          title={isSelf ? 'You cannot deactivate your own account' : undefined}
                          onClick={() => void handleToggleActive(member)}
                        >
                          {member.isActive ? 'Deactivate' : 'Reactivate'}
                        </Button>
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
          icon={<Users className="h-6 w-6" />}
          title="No users match your filters."
          action={
            hasFilters ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('');
                  setActiveFilter('');
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
