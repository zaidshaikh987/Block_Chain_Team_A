import { Ban, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

export function SuspendedPage() {
  const { localSignOut } = useAuth();
  const navigate = useNavigate();

  // Per docs/frontend/01: POST /auth/logout also returns 403 ORG_SUSPENDED,
  // so clear local state directly and return to /login.
  const handleBackToLogin = () => {
    localSignOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100/70">
      <header className="border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 px-4 py-3.5 text-white">
        <div className="mx-auto max-w-md text-center text-sm font-bold tracking-tight">
          VeriChain
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md border-red-200 border-t-4 border-t-red-600 p-8 text-center shadow-md space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
          <Ban className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Organization Suspended</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your organization has been suspended. All active sessions have been revoked. Contact
            your system administrator for assistance restoring access.
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full"
          icon={<LogOut className="h-4 w-4" />}
          onClick={handleBackToLogin}
        >
          Return to Sign In
        </Button>
      </Card>
      </div>
    </div>
  );
}
