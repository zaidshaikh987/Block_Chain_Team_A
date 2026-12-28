import { Clock, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Button, Card, Input, OrgStatusBadge, OrgTypeBadge } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type OrganizationRecord } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';

export function PendingApprovalPage() {
  const { user, refreshProfile, logout, handleApiError } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loadOrg = useCallback(async () => {
    try {
      const data = (await api.organizations.me()) as OrganizationRecord;
      setOrg(data);
      setName(data.name);
      setPhone(data.phone ?? '');
      setAddress(data.address ?? '');
      setCountry(data.country ?? '');
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadOrg();
  }, [loadOrg]);

  const handleCheckStatus = async () => {
    setChecking(true);
    const updated = await refreshProfile();
    setChecking(false);
    if (updated?.organization?.status === 'APPROVED') {
      pushToast({ tone: 'success', title: 'Organization approved!', description: 'Welcome aboard.' });
      navigate('/dashboard', { replace: true });
    } else if (updated?.organization?.status === 'PENDING') {
      pushToast({ tone: 'info', title: 'Still pending review', description: 'An admin has not approved your organization yet.' });
    }
  };

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);
    try {
      const updated = (await api.organizations.updateMe({
        name: name.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        country: country.trim() ? country.trim().toUpperCase() : null,
      })) as OrganizationRecord;
      setOrg(updated);
      pushToast({ tone: 'success', title: 'Organization profile updated' });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100/70">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <div className="flex items-center gap-2 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold">VeriChain</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="border-white/25 bg-white/10 text-white hover:bg-white/20"
            icon={<LogOut className="h-3.5 w-3.5" />}
            onClick={() => void logout().then(() => navigate('/login'))}
          >
            Sign Out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <Card className="border-amber-200 border-t-4 border-t-amber-500 bg-amber-50/70 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Clock className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-amber-950">
                  Awaiting Administrator Approval
                </h1>
                <p className="mt-1 text-sm text-amber-900/90">
                  Signed in as <span className="font-medium">{user?.email}</span>. Your organization
                  is awaiting verification before products, batches, and transfers unlock.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              loading={checking}
              onClick={() => void handleCheckStatus()}
              icon={<RefreshCw className="h-4 w-4" />}
              className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100 shrink-0"
            >
              Check Status
            </Button>
          </div>
        </Card>

        <Card className="border-t-4 border-t-brand-600 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Organization Details</h2>
              <p className="text-xs text-slate-500">
                You may update contact details while waiting for admin review.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {org && <OrgTypeBadge type={org.type} />}
              {org && <OrgStatusBadge status={org.status} />}
            </div>
          </div>

          {error && <ErrorBanner message={error} />}

          <form onSubmit={(e) => void handleSaveOrg(e)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="pending-name"
              label="Organization Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
            />
            <Input
              id="pending-country"
              label="Country (ISO-2)"
              maxLength={2}
              value={country}
              onChange={(e) => setCountry(e.target.value.toUpperCase())}
              error={fieldErrors.country}
            />
            <Input
              id="pending-phone"
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone}
            />
            <Input
              id="pending-address"
              label="Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              error={fieldErrors.address}
            />
            <div className="sm:col-span-2 flex justify-end pt-2">
              <Button type="submit" loading={saving}>
                Save Contact Details
              </Button>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
