import { ERROR_CODES } from '@supply-chain/contracts';
import { ChevronDown, ChevronUp, Lock, QrCode, ShieldCheck } from 'lucide-react';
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
    <div className="grid min-h-screen grid-cols-1 bg-slate-50 lg:grid-cols-12">
      {/* Left Photographic Trust Showcase (Desktop) */}
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:col-span-6">
        <img
          src="/carousel/stage-1-manufacturer.jpg"
          alt="Pharmaceutical supply chain line with QR-labeled batches"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-teal-950/80 to-slate-950/85"
        />

        <div className="relative p-10">
          <Link to="/" className="inline-flex items-center gap-2.5 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">VeriChain</span>
          </Link>
        </div>

        <div className="relative space-y-6 p-10 text-white">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight leading-tight">
              Every custody handoff, cryptographically verified.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-slate-200/90">
              Sign in to register products, track live batch transfers, manage QR labels, and
              verify SHA-256 hash chains anchored on-chain.
            </p>
          </div>

          <div className="grid max-w-md grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
              <Lock className="h-4 w-4 text-emerald-300" />
              <p className="mt-2 font-semibold text-white">HTTP-Only Cookies</p>
              <p className="mt-0.5 text-slate-300">Rotating sessions + CSRF</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              <p className="mt-2 font-semibold text-white">Role-Scoped Ledger</p>
              <p className="mt-0.5 text-slate-300">Append-only audit trail</p>
            </div>
          </div>

          <Link
            to="/verify"
            className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-100 backdrop-blur-sm transition-colors hover:bg-emerald-500/30"
          >
            <QrCode className="h-4 w-4" />
            Customer? Verify a product QR — no login required →
          </Link>
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <main className="flex flex-col items-center justify-center px-5 py-10 lg:col-span-7 xl:col-span-6">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center lg:text-left">
            <Link to="/" className="mb-4 inline-flex items-center gap-2 text-slate-900 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight">VeriChain</span>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Partner Sign In</h1>
            <p className="mt-1 text-sm text-slate-600">
              Access your organization&apos;s supply-chain console.
            </p>
          </div>

          {/* Mobile Customer CTA */}
          <Link
            to="/verify"
            className="flex items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-brand-900 transition-colors hover:bg-brand-100 lg:hidden"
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

          <Card className="border-t-4 border-t-brand-600 p-6 shadow-md space-y-5">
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
      </main>
    </div>
  );
}
