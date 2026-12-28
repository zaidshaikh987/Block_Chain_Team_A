import {
  ArrowRight,
  CheckCircle2,
  Factory,
  Lock,
  QrCode,
  ShieldCheck,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

const PIPELINE = [
  { label: 'Manufacturer', detail: 'Registers product & genesis hash', icon: Factory, cls: 'text-teal-700 bg-teal-50 border-teal-200' },
  { label: 'Distributor', detail: 'Accepts signed custody handoff', icon: Truck, cls: 'text-amber-700 bg-amber-50 border-amber-200' },
  { label: 'Warehouse', detail: 'Logs storage & cold-chain events', icon: Warehouse, cls: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  { label: 'Retailer', detail: 'Sells verified batch to consumer', icon: Store, cls: 'text-sky-700 bg-sky-50 border-sky-200' },
  { label: 'Customer', detail: 'Scans QR — no login required', icon: QrCode, cls: 'text-brand-700 bg-brand-50 border-brand-200' },
];

export function LandingPage() {
  const { status } = useAuth();
  const isSignedIn = status === 'authenticated' || status === 'pending';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight">VeriChain</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              to="/verify"
              className="hidden h-9 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3.5 text-sm font-medium text-brand-700 hover:bg-brand-100 sm:inline-flex"
            >
              <QrCode className="h-4 w-4" />
              Verify Product
            </Link>
            <Link
              to={isSignedIn ? '/dashboard' : '/login'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              {isSignedIn ? 'Open Console' : 'Partner Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-grid-slate border-b border-slate-200 bg-white/70">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hybrid Hash-Chain &amp; Merkle-Anchored Provenance
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Verify every batch from factory floor to customer hand.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Supply-chain partners record append-only, SHA-256 hash-chained custody transfers anchored
              via Merkle roots to Polygon Amoy. Customers verify authenticity instantly with zero
              account or login required.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/verify"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 sm:w-auto"
              >
                <QrCode className="h-4.5 w-4.5" />
                Verify a Product (Scan QR — No Login Required)
              </Link>
              <Link
                to={isSignedIn ? '/dashboard' : '/login'}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 sm:w-auto"
              >
                {isSignedIn ? 'Go to Dashboard' : 'Partner Sign In'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Supply chain partner joining?{' '}
              <Link to="/register" className="font-medium text-brand-700 hover:underline">
                Register your organization
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Pipeline */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="text-xl font-semibold text-slate-900">End-to-End Custody Chain</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every handoff is signed, sequenced, and independently verifiable against an anchored Merkle root.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.label}
                className="relative flex flex-col items-start rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <span
                  className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold ${step.cls}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Stage {i + 1}
                </span>
                <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{step.label}</h3>
                <p className="mt-1 text-xs text-slate-600">{step.detail}</p>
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
                <Icon className="h-5 w-5 text-brand-600" />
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
