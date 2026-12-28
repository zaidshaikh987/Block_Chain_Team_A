import { CheckCircle2, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Button, Card, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { PasswordChecklist } from './RegisterPage';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.auth.resetPassword({ token: token.trim(), newPassword });
      setDone(true);
    } catch (err: unknown) {
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err, 'reset'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-grid-slate flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        <Card className="border-t-4 border-t-brand-600 p-6 shadow-md space-y-5">
          {done ? (
            <div className="text-center space-y-3 py-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-semibold text-slate-900">Password Updated</h1>
              <p className="text-sm text-slate-600">
                Your password has been reset. Sign in with your new credentials.
              </p>
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                Go to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <KeyRound className="h-5 w-5" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">Set New Password</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Use the reset token from your email and choose a strong password.
                </p>
              </div>
              {error && <ErrorBanner message={error} />}
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <Input
                  id="reset-token"
                  label="Reset Token"
                  required
                  className="font-mono text-xs"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  error={fieldErrors.token}
                />
                <div>
                  <Input
                    id="reset-password"
                    label="New Password"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    error={fieldErrors.newPassword}
                  />
                  <PasswordChecklist password={newPassword} />
                </div>
                <Button type="submit" className="w-full" loading={submitting}>
                  Update Password
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
