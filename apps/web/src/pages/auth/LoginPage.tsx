import { ERROR_CODES } from '@supply-chain/contracts';
import { ChevronDown, ChevronUp, QrCode, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/lib/errors';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', label: 'Admin', email: 'admin@supplychain.local', note: 'No org · oversight' },
  { role: 'MANUFACTURER', label: 'Manufacturer', email: 'manufacturer@supplychain.local', note: 'Apex BioPharma' },
  { role: 'DISTRIBUTOR', label: 'Distributor', email: 'distributor@supplychain.local', note: 'SwiftMed' },
  { role: 'WAREHOUSE', label: 'Warehouse', email: 'warehouse@supplychain.local', note: 'Central ColdChain' },
  { role: 'RETAILER', label: 'Retailer', email: 'retailer@supplychain.local', note: 'CareFirst Pharmacy' },
  { role: 'PENDING', label: 'Pending Org', email: 'pending@supplychain.local', note: 'ORG_PENDING screen' },
  { role: 'SUSPENDED', label: 'Suspended Org', email: 'suspended@supplychain.local', note: 'ORG_SUSPENDED screen' },
];

export function LoginPage() {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showDemo, setShowDemo] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    clearSessionNotice();
    setSubmitting(true);
    try {
      const nextStatus = await login(email.trim(), password);
      if (nextStatus === 'suspended') {
        navigate('/suspended', { replace: true });
      } else if (nextStatus === 'pending') {
        navigate('/pending-approval', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err: unknown) {
      const code = getErrorCode(err);
      if (code === ERROR_CODES.VALIDATION_FAILED) {
        const parsed = getFieldErrors(err);
        setFieldErrors(parsed.fields);
        setFormError(parsed.formError ?? getErrorMessage(err, 'login'));
      } else {
        setFormError(getErrorMessage(err, 'login'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-grid-slate flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5 text-slate-900">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <span className="text-xl font-bold tracking-tight">VeriChain</span>
          </Link>
          <p className="mt-2 text-sm text-slate-600">
            Sign in to the Supply Chain Partner &amp; Admin Console
          </p>
        </div>

        {/* Prominent Customer No-Login CTA */}
        <Link
          to="/verify"
          className="flex items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-brand-900 transition-colors hover:bg-brand-100"
        >
          <div className="flex items-center gap-3">
            <QrCode className="h-5 w-5 shrink-0 text-brand-700" />
            <div>
              <p className="text-xs font-semibold">Are you a customer?</p>
              <p className="text-xs text-brand-800/90">
                Verify a product QR code — no login required
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-brand-700">Verify →</span>
        </Link>

        <Card className="p-6 space-y-5">
          {sessionNotice && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {sessionNotice}
            </div>
          )}

          {formError && <ErrorBanner message={formError} />}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Input
              id="login-email"
              label="Work Email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@organization.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-sm font-medium text-slate-700">
                  Password <span className="text-red-600">*</span>
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-700 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
              />
            </div>

            <Button type="submit" className="w-full" size="lg" loading={submitting}>
              Sign In
            </Button>
          </form>

          <p className="text-center text-xs text-slate-600">
            New supply-chain partner?{' '}
            <Link to="/register" className="font-semibold text-brand-700 hover:underline">
              Register organization
            </Link>
          </p>
        </Card>

        {/* Collapsible Seeded Demo Accounts */}
        <Card className="overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDemo((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>Demo Accounts (Seed Password: ChangeMe12345!)</span>
            {showDemo ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {showDemo && (
            <div className="grid grid-cols-1 gap-1.5 border-t border-slate-100 p-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('ChangeMe12345!');
                    setFormError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <p className="text-xs font-semibold text-slate-900">{acct.label}</p>
                  <p className="truncate text-[11px] text-slate-500">{acct.note}</p>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
