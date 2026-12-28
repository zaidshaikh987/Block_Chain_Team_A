import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Button, Card, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.auth.forgotPassword({ email: email.trim() });
      setSent(true);
    } catch (err: unknown) {
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-grid-slate flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-4">
        <Card className="border-t-4 border-t-brand-600 p-6 shadow-md space-y-5">
          {sent ? (
            <div className="text-center space-y-3 py-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-semibold text-slate-900">Check Your Inbox</h1>
              <p className="text-sm text-slate-600">
                If an account exists for <span className="font-medium">{email}</span>, a password
                reset link has been sent. (In local development without SMTP, check the API console
                logs.)
              </p>
              <Link
                to="/login"
                className="mt-2 inline-flex h-10 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Mail className="h-5 w-5" />
                </div>
                <h1 className="text-lg font-semibold text-slate-900">Reset Your Password</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter your work email and we&apos;ll send a single-use reset link.
                </p>
              </div>
              {error && <ErrorBanner message={error} />}
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <Input
                  id="forgot-email"
                  label="Work Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldErrors.email}
                />
                <Button type="submit" className="w-full" loading={submitting}>
                  Send Reset Link
                </Button>
              </form>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </Link>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
