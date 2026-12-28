import type { Role } from '@supply-chain/contracts';
import {
  ArrowLeftRight,
  Boxes,
  Building2,
  ClipboardList,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  QrCode,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getInitials } from '@/lib/analytics';
import {
  api,
  type OrganizationRecord,
  type Paginated,
  type TransferRecord,
} from '@/lib/api';
import { ORG_TYPE_META } from '@/lib/format';
import { cn } from './ui';

const ROLE_LABELS: Record<Role, { label: string; cls: string }> = {
  ADMIN: { label: 'Admin', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  MANUFACTURER: { label: 'Manufacturer', cls: 'bg-teal-500/20 text-teal-200 border-teal-400/35' },
  DISTRIBUTOR: { label: 'Distributor', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35' },
  WAREHOUSE: { label: 'Warehouse', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35' },
  RETAILER: { label: 'Retailer', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
};

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  match?: (pathname: string, search: string) => boolean;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [incomingCount, setIncomingCount] = useState<number>(0);
  const [pendingOrgCount, setPendingOrgCount] = useState<number>(0);

  const isAdmin = user?.role === 'ADMIN';
  const isManufacturer = user?.role === 'MANUFACTURER';

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        if (isAdmin) {
          const res = (await api.organizations.list({
            status: 'PENDING',
            page: 1,
            limit: 1,
          })) as Paginated<OrganizationRecord>;
          if (active) setPendingOrgCount(res.meta.total);
        } else if (!isManufacturer) {
          const res = (await api.custody.listTransfers({
            incoming: true,
            status: 'PENDING',
            page: 1,
            limit: 1,
          })) as Paginated<TransferRecord>;
          if (active) setIncomingCount(res.meta.total);
        }
      } catch {
        // Non-blocking badge count fetch
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin, isManufacturer, location.pathname, user]);

  if (!user) return null;

  const coreNav: NavItem[] = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Products', to: '/products', icon: Package },
    { label: 'Batches', to: '/batches', icon: Boxes },
  ];

  // Per docs/frontend/05-role-navigation.md:
  // MANUFACTURER never sees transfer-accept; ADMIN has no org-scoped inbox.
  if (!isManufacturer && !isAdmin) {
    coreNav.push({
      label: 'Incoming Transfers',
      to: '/transfers?tab=incoming',
      icon: Inbox,
      badge: incomingCount > 0 ? incomingCount : undefined,
      match: (pathname, search) =>
        pathname === '/transfers' && (!search || search.includes('tab=incoming')),
    });
  }

  coreNav.push({
    label: isAdmin ? 'All Transfers' : isManufacturer ? 'Transfers' : 'Transfer History',
    to: isManufacturer || isAdmin ? '/transfers' : '/transfers?tab=all',
    icon: ArrowLeftRight,
    match: (pathname, search) => {
      if (pathname !== '/transfers') return false;
      if (isManufacturer || isAdmin) return true;
      return search.includes('tab=all');
    },
  });

  const adminNav: NavItem[] = isAdmin
    ? [
        {
          label: 'Organizations',
          to: '/admin/organizations',
          icon: Building2,
          badge: pendingOrgCount > 0 ? pendingOrgCount : undefined,
        },
        { label: 'Users', to: '/admin/users', icon: Users },
        { label: 'Oversight & Anchors', to: '/admin/oversight', icon: ClipboardList },
      ]
    : [];

  // ADMIN has no organization (API returns 404 on /organizations/me) — hide completely!
  const settingsNav: NavItem[] = [
    ...(!isAdmin ? [{ label: 'My Organization', to: '/settings/org', icon: Building2 }] : []),
    { label: 'Security', to: '/settings/security', icon: Lock },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavList = (items: NavItem[], onClick?: () => void) =>
    items.map((item) => {
      const Icon = item.icon;
      const isCustomActive = item.match
        ? item.match(location.pathname, location.search)
        : undefined;

      return (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onClick}
          className={({ isActive }) => {
            const active = isCustomActive !== undefined ? isCustomActive : isActive;
            return cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all',
              active
                ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/25 shadow-[inset_2px_0_0_#34d399]'
                : 'text-slate-300 hover:bg-white/5 hover:text-white',
            );
          }}
        >
          <Icon className="h-4.5 w-4.5 shrink-0" />
          <span className="flex-1 truncate">{item.label}</span>
          {item.badge !== undefined && (
            <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
              {item.badge}
            </span>
          )}
        </NavLink>
      );
    });

  const roleStyle = ROLE_LABELS[user.role];

  const sidebarContent = (onItemClick?: () => void) => (
    <div className="flex h-full flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-teal-950 text-white">
      <div className="flex h-14 items-center gap-2.5 border-b border-white/10 px-5">
        <Link to="/dashboard" onClick={onItemClick} className="flex items-center gap-2.5 text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm ring-1 ring-emerald-400/30">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight">VeriChain</span>
            <span className="block text-[10px] font-semibold tracking-wider text-emerald-300/80 uppercase">
              Supply Ledger
            </span>
          </div>
        </Link>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
            Operations
          </p>
          {renderNavList(coreNav, onItemClick)}
        </div>

        {adminNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
              Administration
            </p>
            {renderNavList(adminNav, onItemClick)}
          </div>
        )}

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
            Account
          </p>
          {renderNavList(settingsNav, onItemClick)}
        </div>

        <div className="space-y-1 border-t border-white/10 pt-4">
          <Link
            to="/verify"
            onClick={onItemClick}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/10 hover:text-emerald-200"
          >
            <QrCode className="h-4.5 w-4.5 shrink-0" />
            Public QR Verify
          </Link>
        </div>
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white ring-2 ring-emerald-400/30">
              {getInitials(user.fullName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
              <p className="truncate text-[11px] text-slate-400">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-red-400/40 hover:bg-red-500/20 hover:text-red-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-100/70">
      {/* Desktop Dark Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {sidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-10 w-68 max-w-[85vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3.5 right-3 z-20 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Matching Dark Header Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 px-4 text-white shadow-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            {user.organization ? (
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="truncate text-sm font-semibold text-white">
                  {user.organization.name}
                </span>
                <span
                  className={cn(
                    'hidden rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-100 sm:inline-flex',
                  )}
                >
                  {ORG_TYPE_META[user.organization.type].label}
                </span>
              </div>
            ) : (
              <span className="text-sm font-semibold text-white">
                System Administration Console
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <Link
              to="/verify"
              className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-emerald-200 transition-colors hover:bg-white/10 sm:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5" />
              Verify QR
            </Link>
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                roleStyle.cls,
              )}
            >
              {roleStyle.label}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="no-print border-t border-white/10 bg-slate-950 px-6 py-3 text-center text-[11px] text-slate-400">
          VeriChain — Blockchain-Based Supply Chain Tracking System
        </footer>
      </div>
    </div>
  );
}
