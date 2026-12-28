import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import { Button, Card, ConfirmDialog, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { PasswordChecklist } from '../auth/RegisterPage';

export function SecurityPage() {
  const { handleApiError, localSignOut } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);
    try {
      await api.auth.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      pushToast({
        tone: 'success',
        title: 'Password updated',
        description: 'Other active sessions have been rotated.',
      });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await api.auth.logoutAll();
      localSignOut('All sessions were revoked. Please sign in again.');
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Could not revoke sessions', description: getErrorMessage(err) });
    } finally {
      setLoggingOutAll(false);
      setConfirmLogoutAll(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <FeatureHero
        compact
        image="/carousel/stage-5-customer.jpg"
        scrim="from-slate-950/92 via-slate-900/80 to-teal-950/65"
        eyebrow="Account"
        icon={<ShieldCheck className="h-3.5 w-3.5" />}
        title="Security & Sessions"
        description="Update your password or revoke all active browser and API refresh sessions."
      />

      <Card className="border-t-4 border-t-brand-600 p-6 space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <Lock className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
        </div>

        {error && <ErrorBanner message={error} />}

        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
          <Input
            id="sec-current"
            label="Current Password"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={fieldErrors.currentPassword}
          />
          <div>
            <Input
              id="sec-new"
              label="New Password"
              type="password"
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={fieldErrors.newPassword}
            />
            <PasswordChecklist password={newPassword} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Update Password
            </Button>
          </div>
        </form>
      </Card>

      <Card className="border-red-200 border-t-4 border-t-red-600 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Revoke All Sessions</h2>
            <p className="mt-1 text-sm text-slate-600">
              Signs out every device immediately by revoking all refresh token families.
            </p>
          </div>
          <Button
            variant="danger"
            icon={<LogOut className="h-4 w-4" />}
            onClick={() => setConfirmLogoutAll(true)}
          >
            Sign Out Everywhere
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmLogoutAll}
        onClose={() => setConfirmLogoutAll(false)}
        onConfirm={() => void handleLogoutAll()}
        title="Sign out of all devices?"
        description="Every active session using your account will be terminated and you will be redirected to the sign-in screen."
        confirmLabel="Revoke All Sessions"
        danger
        loading={loggingOutAll}
      />
    </div>
  );
}
