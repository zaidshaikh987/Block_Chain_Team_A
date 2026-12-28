import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Factory,
  Lock,
  QrCode,
  ShieldCheck,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingCarousel } from '@/components/LandingCarousel';
import { useAuth } from '@/context/AuthContext';

const PIPELINE = [
  {
    label: 'Manufacturer',
    detail: 'Registers product & genesis hash',
    icon: Factory,
    cls: 'text-teal-700 bg-teal-50 border-teal-200',
  },
  {
    label: 'Distributor',
    detail: 'Accepts signed custody handoff',
    icon: Truck,
    cls: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  {
    label: 'Warehouse',
    detail: 'Logs storage & cold-chain events',
    icon: Warehouse,
    cls: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  {
    label: 'Retailer',
    detail: 'Sells verified batch to consumer',
    icon: Store,
    cls: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  {
    label: 'Customer',
    detail: 'Scans QR — no login required',
    icon: QrCode,
    cls: 'text-brand-700 bg-brand-50 border-brand-200',
  },
];

export function LandingPage() {
  const { status } = useAuth();
  const isSignedIn = status === 'authenticated';
  const isPending = status === 'pending';

  const secondaryTo = isPending ? '/pending-approval' : isSignedIn ? '/dashboard' : '/login';
  const secondaryLabel = isPending
    ? 'View Approval Status'
    : isSignedIn
      ? 'Open Console'
      : 'Partner Sign In';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight">VeriChain</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/verify"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 sm:px-3.5 sm:text-sm"
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Verify Product</span>
              <span className="sm:hidden">Verify</span>
            </Link>
            <Link
              to={secondaryTo}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 sm:px-3.5 sm:text-sm"
            >
              {secondaryLabel}
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Width Supply Chain Stage Image Carousel ABOVE Hero Headline */}
      <section className="bg-grid-slate relative border-b border-slate-200 bg-white/85">
        <div className="mx-auto max-w-[1440px] px-3 pt-4 pb-10 sm:px-6 sm:pt-4 sm:pb-12 space-y-6">
          <LandingCarousel />

          {/* Centered Hero Headline & CTAs */}
          <div className="mx-auto max-w-3xl text-center space-y-3.5">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[44px] leading-[1.12]">
              Verify every batch from factory floor to customer hand.
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Supply-chain partners record append-only, SHA-256 hash-chained custody transfers
              anchored via Merkle roots to Polygon Amoy. Customers verify authenticity instantly
              with zero account or login required.
            </p>

            <div className="flex flex-col items-stretch justify-center gap-3 pt-1 sm:flex-row">
              <Link
                to="/verify"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
              >
                <QrCode className="h-4.5 w-4.5 shrink-0" />
                Verify a Product (No Login Required)
              </Link>
              <Link
                to={secondaryTo}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50"
              >
                {secondaryLabel}
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              Supply chain partner joining?{' '}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Register your organization
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Pipeline */}
      <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="text-xl font-semibold text-slate-900">End-to-End Custody Chain</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every handoff is signed, sequenced, and independently verifiable against an anchored
            Merkle root.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((step, i) => {
            const Icon = step.icon;
            const isLast = i === PIPELINE.length - 1;
            return (
              <div key={step.label} className="relative flex items-stretch">
                <div className="flex flex-1 flex-col items-start rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
                  <span
                    className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg border ${step.cls}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Stage {i + 1}
                  </span>
                  <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{step.label}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.detail}</p>
                </div>
                {!isLast && (
                  <ChevronRight
                    aria-hidden="true"
                    className="hidden h-5 w-5 shrink-0 self-center text-slate-300 lg:mx-[-10px] lg:z-10 lg:block lg:rounded-full lg:bg-slate-50"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Trust pillars */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              icon: Lock,
              title: 'Tamper-Evident Append-Only Ledger',
              desc: 'Database triggers block UPDATE/DELETE on custody events. Recomputing the SHA-256 chain exposes any altered record.',
            },
            {
              icon: CheckCircle2,
              title: 'Public Proof Without PII',
              desc: 'Customers verify origin, dates, journey, and blockchain anchors through a strict whitelist — no account, no cookies, no UUIDs.',
            },
            {
              icon: ShieldCheck,
              title: 'HMAC-Signed Batch QR Labels',
              desc: 'Timing-safe signature verification rejects forged, expired, rotated, or revoked QR codes immediately on scan.',
            },
          ].map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{pillar.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        VeriChain — Blockchain-Based Supply Chain Tracking System (SRS v1.0)
      </footer>
    </div>
  );
}
