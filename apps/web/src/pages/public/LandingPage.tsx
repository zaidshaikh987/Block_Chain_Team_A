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
import { LandingCarousel } from '@/components/LandingCarousel';
import { useAuth } from '@/context/AuthContext';

const PIPELINE = [
  {
    step: '01',
    label: 'Manufacturer',
    detail: 'Registers product SKUs, manufacturing dates, and genesis custody hash.',
    icon: Factory,
    topBorder: 'border-t-teal-600',
    iconBg: 'bg-teal-600 text-white',
    pill: 'text-teal-700 bg-teal-50 border-teal-200',
  },
  {
    step: '02',
    label: 'Distributor',
    detail: 'Accepts signed custody handoffs within live transfer TTL windows.',
    icon: Truck,
    topBorder: 'border-t-amber-500',
    iconBg: 'bg-amber-500 text-white',
    pill: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  {
    step: '03',
    label: 'Warehouse',
    detail: 'Logs cold-chain receipts and storage milestones onto the ledger.',
    icon: Warehouse,
    topBorder: 'border-t-indigo-600',
    iconBg: 'bg-indigo-600 text-white',
    pill: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  {
    step: '04',
    label: 'Retailer',
    detail: 'Confirms stock authenticity and marks terminal retail handoff.',
    icon: Store,
    topBorder: 'border-t-sky-600',
    iconBg: 'bg-sky-600 text-white',
    pill: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  {
    step: '05',
    label: 'Customer',
    detail: 'Scans the batch QR code to verify origin — zero account required.',
    icon: QrCode,
    topBorder: 'border-t-emerald-600',
    iconBg: 'bg-emerald-600 text-white',
    pill: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
];

const PILLARS = [
  {
    icon: Lock,
    title: 'Tamper-Evident Append-Only Ledger',
    desc: 'Database triggers block UPDATE and DELETE on custody events. Recomputing the SHA-256 chain instantly exposes any altered record.',
  },
  {
    icon: CheckCircle2,
    title: 'Public Proof Without Personal Data',
    desc: 'Customers verify origin, dates, journey, and blockchain anchors through a strict whitelist — no account, no cookies, no UUIDs.',
  },
  {
    icon: ShieldCheck,
    title: 'HMAC-Signed Batch QR Labels',
    desc: 'Timing-safe signature verification rejects forged, expired, rotated, or revoked QR codes immediately on scan.',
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
      {/* Matching Dark Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-5 sm:px-8 lg:px-10">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight">VeriChain</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/verify"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 sm:px-3.5 sm:text-sm"
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Verify Product</span>
              <span className="sm:hidden">Verify</span>
            </Link>
            <Link
              to={secondaryTo}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 sm:px-3.5 sm:text-sm"
            >
              {secondaryLabel}
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Bleed Sliding Photo Carousel */}
      <LandingCarousel />

      {/* Balanced Full-Width Action Band (Headline Left, CTAs Right — Above the Fold!) */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-7 sm:px-8 sm:py-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:text-[34px] leading-tight">
              Verify every batch from factory floor to customer hand.
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              Supply-chain partners record append-only, SHA-256 hash-chained custody transfers
              anchored to Polygon Amoy. Customers verify authenticity instantly with no login.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 shrink-0 sm:flex-row sm:items-center lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
            <Link
              to="/verify"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 whitespace-nowrap"
            >
              <QrCode className="h-4.5 w-4.5 shrink-0" />
              Verify a Product (No Login)
            </Link>
            <Link
              to={secondaryTo}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {secondaryLabel}
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>
        </div>
      </section>

      {/* End-to-End Custody Chain Cards */}
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              End-to-End Custody Chain
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every handoff is signed, sequenced, and verifiable against an anchored Merkle root.
            </p>
          </div>
          <Link
            to="/register"
            className="text-xs font-semibold text-brand-700 hover:underline whitespace-nowrap"
          >
            New partner? Register organization →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`flex flex-col rounded-xl border border-slate-200 border-t-4 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${item.topBorder}`}
              >
                <div className="mb-4 flex items-center justify-between">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${item.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${item.pill}`}
                  >
                    {item.step}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{item.label}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* High-Contrast Dark Trust & Integrity Band */}
      <section className="bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 text-white">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-colors hover:bg-white/10"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-bold text-white">{pillar.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{pillar.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-slate-950 py-5 text-center text-xs text-slate-400">
        VeriChain — Blockchain-Based Supply Chain Tracking System (SRS v1.0)
      </footer>
    </div>
  );
}
