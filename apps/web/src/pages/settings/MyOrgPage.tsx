import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Button,
  Card,
  Input,
  OrgStatusBadge,
  OrgTypeBadge,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type OrganizationRecord } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';

export function MyOrgPage() {
  const { handleApiError, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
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
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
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
      await refreshProfile();
      pushToast({ tone: 'success', title: 'Organization profile saved' });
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
    <div className="space-y-6 max-w-4xl">
      <FeatureHero
        compact
        image="/carousel/stage-4-retailer.jpg"
        scrim="from-teal-950/92 via-slate-900/80 to-slate-950/65"
        eyebrow="Settings"
        icon={<Building2 className="h-3.5 w-3.5" />}
        title="My Organization"
        description="Manage your organization's public display name, origin country, and contact details."
      />

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <Card className="border-t-4 border-t-brand-600 p-6">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : org ? (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{org.email}</p>
                <p className="text-xs text-slate-500">Registered organization contact email</p>
              </div>
              <div className="flex items-center gap-2">
                <OrgTypeBadge type={org.type} />
                <OrgStatusBadge status={org.status} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="org-name"
                label="Organization Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
              />
              <Input
                id="org-country"
                label="Country (ISO-2)"
                maxLength={2}
                placeholder="IN"
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
                error={fieldErrors.country}
              />
              <Input
                id="org-phone"
                label="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                error={fieldErrors.phone}
              />
              <Input
                id="org-address"
                label="Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                error={fieldErrors.address}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
