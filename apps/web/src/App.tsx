import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import {
  RedirectIfAuthed,
  RequireAuth,
  RequirePending,
  RequireRole,
} from '@/components/RouteGuards';
import { ToastContainer } from '@/components/ToastContainer';
import { Card } from '@/components/ui';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AdminOrgDetailPage } from '@/pages/admin/AdminOrgDetailPage';
import { AdminOrgsPage } from '@/pages/admin/AdminOrgsPage';
import { AdminOversightPage } from '@/pages/admin/AdminOversightPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { PendingApprovalPage } from '@/pages/auth/PendingApprovalPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { SuspendedPage } from '@/pages/auth/SuspendedPage';
import { BatchCreatePage } from '@/pages/batches/BatchCreatePage';
import { BatchDetailPage } from '@/pages/batches/BatchDetailPage';
import { BatchesListPage } from '@/pages/batches/BatchesListPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { ProductCreatePage } from '@/pages/products/ProductCreatePage';
import { ProductDetailPage } from '@/pages/products/ProductDetailPage';
import { ProductsListPage } from '@/pages/products/ProductsListPage';
import { LandingPage } from '@/pages/public/LandingPage';
import { PublicVerifyPage } from '@/pages/public/PublicVerifyPage';
import { VerifyEntryPage } from '@/pages/public/VerifyEntryPage';
import { MyOrgPage } from '@/pages/settings/MyOrgPage';
import { SecurityPage } from '@/pages/settings/SecurityPage';
import { TransfersPage } from '@/pages/transfers/TransfersPage';

function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md p-8 text-center space-y-4">
        <p className="font-mono text-3xl font-bold text-slate-300">404</p>
        <h1 className="text-lg font-semibold text-slate-900">Page Not Found</h1>
        <p className="text-sm text-slate-600">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="flex justify-center gap-2 pt-1">
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
          >
            Go Home
          </Link>
          <Link
            to="/verify"
            className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Verify QR
          </Link>
        </div>
      </Card>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Public / Customer (zero auth, zero cookies required) */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/verify" element={<VerifyEntryPage />} />
            <Route path="/v/:payload" element={<PublicVerifyPage />} />

            {/* Auth Entry */}
            <Route
              path="/login"
              element={
                <RedirectIfAuthed>
                  <LoginPage />
                </RedirectIfAuthed>
              }
            />
            <Route
              path="/register"
              element={
                <RedirectIfAuthed>
                  <RegisterPage />
                </RedirectIfAuthed>
              }
            />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Org Status Branches */}
            <Route
              path="/pending-approval"
              element={
                <RequirePending>
                  <PendingApprovalPage />
                </RequirePending>
              }
            />
            <Route path="/suspended" element={<SuspendedPage />} />

            {/* Authenticated Console */}
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <AppShell>
                    <DashboardPage />
                  </AppShell>
                </RequireAuth>
              }
            />

            <Route
              path="/products"
              element={
                <RequireAuth>
                  <AppShell>
                    <ProductsListPage />
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/products/new"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['MANUFACTURER']}>
                      <ProductCreatePage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/products/:id"
              element={
                <RequireAuth>
                  <AppShell>
                    <ProductDetailPage />
                  </AppShell>
                </RequireAuth>
              }
            />

            <Route
              path="/batches"
              element={
                <RequireAuth>
                  <AppShell>
                    <BatchesListPage />
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/batches/new"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['MANUFACTURER']}>
                      <BatchCreatePage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/batches/:id"
              element={
                <RequireAuth>
                  <AppShell>
                    <BatchDetailPage />
                  </AppShell>
                </RequireAuth>
              }
            />

            <Route
              path="/transfers"
              element={
                <RequireAuth>
                  <AppShell>
                    <TransfersPage />
                  </AppShell>
                </RequireAuth>
              }
            />

            {/* Admin Only */}
            <Route
              path="/admin/organizations"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['ADMIN']}>
                      <AdminOrgsPage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/admin/organizations/:id"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['ADMIN']}>
                      <AdminOrgDetailPage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/admin/users"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['ADMIN']}>
                      <AdminUsersPage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/admin/oversight"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['ADMIN']}>
                      <AdminOversightPage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />

            {/* Settings */}
            <Route
              path="/settings/org"
              element={
                <RequireAuth>
                  <AppShell>
                    <RequireRole roles={['MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER']}>
                      <MyOrgPage />
                    </RequireRole>
                  </AppShell>
                </RequireAuth>
              }
            />
            <Route
              path="/settings/security"
              element={
                <RequireAuth>
                  <AppShell>
                    <SecurityPage />
                  </AppShell>
                </RequireAuth>
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <ToastContainer />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
