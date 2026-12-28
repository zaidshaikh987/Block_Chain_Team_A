import type { Role } from '@supply-chain/contracts';
import { Loader2, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Card } from './ui';

function BootSplash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
      <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      <p className="text-sm font-medium">Checking session…</p>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <BootSplash />;
  if (status === 'suspended') return <Navigate to="/suspended" replace />;
  if (status === 'pending') return <Navigate to="/pending-approval" replace />;
  if (status === 'anonymous') {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return <>{children}</>;
}

export function RequirePending({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') return <BootSplash />;
  if (status === 'suspended') return <Navigate to="/suspended" replace />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  if (status === 'anonymous') return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') return <BootSplash />;
  if (status === 'pending') return <Navigate to="/pending-approval" replace />;
  if (status === 'suspended') return <Navigate to="/suspended" replace />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: Role[];
  children: ReactNode;
}) {
  const { user } = useAuth();

  if (!user || !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <Card className="p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
          <p className="mt-1 text-sm text-slate-600">
            You don&apos;t have permission to view this page with your current role (
            {user?.role ?? 'UNKNOWN'}).
          </p>
          <Link
            to="/dashboard"
            className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
          >
            Back to Dashboard
          </Link>
        </Card>
      </div>
    );
  }
  return <>{children}</>;
}
