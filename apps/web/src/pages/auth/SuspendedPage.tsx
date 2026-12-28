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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md border-red-200 p-8 text-center space-y-4">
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
  );
}
