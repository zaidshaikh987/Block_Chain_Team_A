import { ORG_TYPES, type OrgType } from '@supply-chain/contracts';
import { Check, ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Button, Card, Input, Select } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { ORG_TYPE_META } from '@/lib/format';

export function PasswordChecklist({ password }: { password: string }) {
  const rules = [
    { ok: password.length >= 12 && password.length <= 128, label: '12–128 characters' },
    { ok: /[A-Z]/.test(password), label: 'One uppercase letter' },
    { ok: /[a-z]/.test(password), label: 'One lowercase letter' },
    { ok: /[0-9]/.test(password), label: 'One digit' },
  ];
  return (
    <ul className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
      {rules.map((r) => (
        <li
          key={r.label}
          className={`flex items-center gap-1.5 ${r.ok ? 'text-emerald-700' : 'text-slate-500'}`}
        >
          {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 opacity-40" />}
          {r.label}
        </li>
      ))}
    </ul>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrgType>('MANUFACTURER');
  const [organizationEmail, setOrganizationEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('IN');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const nextStatus = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        organizationName: organizationName.trim(),
        organizationType,
        ...(organizationEmail.trim() ? { organizationEmail: organizationEmail.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
        ...(country.trim() ? { country: country.trim().toUpperCase() } : {}),
      });
      navigate(nextStatus === 'pending' ? '/pending-approval' : '/dashboard', { replace: true });
    } catch (err: unknown) {
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setFormError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-slate-100/70 lg:grid-cols-12">
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:col-span-4 lg:flex lg:flex-col lg:justify-between">
        <img
          src="/carousel/stage-2-distributor.jpg"
          alt="Supply chain distribution hub loading dock"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-slate-950/92 via-teal-950/82 to-slate-950/85"
        />
        <div className="relative p-8">
          <Link to="/" className="inline-flex items-center gap-2 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">VeriChain</span>
          </Link>
        </div>
        <div className="relative space-y-3 p-8 text-white">
          <h2 className="text-2xl font-bold tracking-tight leading-snug">
            Join the verified supply chain network.
          </h2>
          <p className="text-sm leading-relaxed text-slate-200/90">
            Manufacturers, distributors, warehouses, and retailers sign up once. Admin approval
            unlocks full custody tracking and QR signing.
          </p>
        </div>
      </aside>

      <main className="flex flex-col items-center justify-center px-4 py-10 lg:col-span-8">
        <div className="w-full max-w-2xl space-y-5">
          <div className="text-center lg:text-left">
            <Link to="/" className="mb-3 inline-flex items-center gap-2 text-slate-900 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight">VeriChain</span>
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">Register Your Organization</h1>
            <p className="mt-1 text-sm text-slate-600">
              New partner accounts start in <span className="font-semibold">Pending Approval</span>{' '}
              until verified by a system administrator.
            </p>
          </div>

          <Card className="border-t-4 border-t-brand-600 p-6 shadow-md space-y-5">
          {formError && <ErrorBanner message={formError} />}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="space-y-4">
              <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Primary Account
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="reg-fullName"
                  label="Full Name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.fullName}
                />
                <Input
                  id="reg-email"
                  label="Work Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldErrors.email}
                />
              </div>
              <div>
                <Input
                  id="reg-password"
                  label="Password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={fieldErrors.password}
                />
                <PasswordChecklist password={password} />
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-5">
              <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Organization Profile
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="reg-orgName"
                  label="Organization Name"
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  error={fieldErrors.organizationName}
                />
                <Select
                  id="reg-orgType"
                  label="Organization Type"
                  required
                  value={organizationType}
                  onChange={(e) => setOrganizationType(e.target.value as OrgType)}
                  error={fieldErrors.organizationType}
                >
                  {ORG_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {ORG_TYPE_META[type].label}
                    </option>
                  ))}
                </Select>
                <Input
                  id="reg-orgEmail"
                  label="Organization Contact Email"
                  type="email"
                  placeholder="Optional — defaults to work email"
                  value={organizationEmail}
                  onChange={(e) => setOrganizationEmail(e.target.value)}
                  error={fieldErrors.organizationEmail}
                />
                <Input
                  id="reg-country"
                  label="Country (ISO-2)"
                  maxLength={2}
                  placeholder="IN"
                  value={country}
                  onChange={(e) => setCountry(e.target.value.toUpperCase())}
                  error={fieldErrors.country}
                />
                <Input
                  id="reg-phone"
                  label="Phone"
                  placeholder="+91-22-5555-0100"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  error={fieldErrors.phone}
                />
                <Input
                  id="reg-address"
                  label="Address"
                  placeholder="Optional street & city"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  error={fieldErrors.address}
                />
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" loading={submitting}>
              Create Organization Account
            </Button>
          </form>

          <p className="text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-brand-700 hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
      </main>
    </div>
  );
}
