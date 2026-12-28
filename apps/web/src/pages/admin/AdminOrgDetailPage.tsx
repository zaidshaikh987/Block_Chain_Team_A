import { ORG_TYPES, type Role } from '@supply-chain/contracts';
import { ArrowLeft, Building2, Info, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Badge,
  Button,
  Card,
  OrgStatusBadge,
  OrgTypeBadge,
  Select,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type OrganizationDetail, type OrgMemberUser } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatCountry, formatDateTime, ORG_TYPE_META } from '@/lib/format';

export function AdminOrgDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user, handleApiError } = useAuth();
  const { pushToast } = useToast();

  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = (await api.organizations.getById(id)) as OrganizationDetail;
      setOrg(data);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRoleChange = async (member: OrgMemberUser, role: Role) => {
    setBusyUserId(member.id);
    try {
      await api.organizations.updateUserRole(member.id, { role });
      pushToast({ tone: 'success', title: 'Role updated', description: `${member.fullName} → ${role}` });
      await load();
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not update role', description: getErrorMessage(err) });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleActive = async (member: OrgMemberUser) => {
    setBusyUserId(member.id);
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
      pushToast({ tone: 'error', title: 'Could not update user', description: getErrorMessage(err) });
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/organizations"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Organizations
        </Link>
        <FeatureHero
          compact
          image="/carousel/stage-4-retailer.jpg"
          scrim="from-slate-950/92 via-slate-900/80 to-indigo-950/65"
          eyebrow="Admin · Organization Detail"
          icon={<Building2 className="h-3.5 w-3.5" />}
          title={org?.name ?? 'Loading…'}
          description={org ? `${org.email} · ${formatCountry(org.country)}` : undefined}
          actions={
            org && (
              <div className="flex items-center gap-2">
                <OrgTypeBadge type={org.type} />
                <OrgStatusBadge status={org.status} />
              </div>
            )
          }
        />
      </div>

      {/* Explicit DIV-05 transparency note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-100/70 px-4 py-3 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <span>
          Member users are loaded from <code className="font-mono">GET /organizations/:id</code>{' '}
          (per DIV-05, no global <code className="font-mono">/organizations/users</code> endpoint
          exists yet).
        </span>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <Card className="p-6 space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-36 w-full" />
        </Card>
      ) : org ? (
        <>
          <Card className="border-t-4 border-t-indigo-600 p-6">
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Phone</dt>
                <dd className="mt-0.5 text-slate-900">{org.phone ?? '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Address</dt>
                <dd className="mt-0.5 text-slate-900">{org.address ?? '—'}</dd>
              </div>
            </dl>
          </Card>

          <Card className="overflow-hidden border-t-4 border-t-brand-600">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
              <Users className="h-4.5 w-4.5 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Organization Members ({org.users.length})
              </h2>
            </div>

            {org.users.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No users belong to this organization.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-3">User</th>
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Last Login</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {org.users.map((member) => {
                      const isSelf = member.id === user?.id;
                      const isBusy = busyUserId === member.id;
                      return (
                        <tr key={member.id}>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">{member.fullName}</p>
                            <p className="text-xs text-slate-500">{member.email}</p>
                          </td>
                          <td className="px-5 py-3.5 w-44">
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
                          </td>
                          <td className="px-5 py-3.5">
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
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            {formatDateTime(member.lastLoginAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Button
                              size="sm"
                              variant={member.isActive ? 'danger' : 'outline'}
                              disabled={isSelf || isBusy}
                              loading={isBusy}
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
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
