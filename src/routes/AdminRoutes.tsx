import { Loader2 } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RequireAdminMfa } from '@/components/auth/RequireAdminMfa';
import { AdminLayout } from '@/components/layout/AdminLayout';
import Index from '@/pages/Index';
import NotFound from '@/pages/NotFound';

const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'));
const AdminDealers = lazy(() => import('@/pages/admin/AdminDealers'));
const AdminDealerDetail = lazy(() => import('@/pages/admin/AdminDealerDetail'));
const AdminMemberDetail = lazy(() => import('@/pages/admin/AdminMemberDetail'));
const AdminAuditLog = lazy(() => import('@/pages/admin/AdminAuditLog'));
const AdminSupport = lazy(() => import('@/pages/admin/AdminSupport'));
const AdminSupportDetail = lazy(() => import('@/pages/admin/AdminSupportDetail'));
const AdminMonitorizare = lazy(() => import('@/pages/admin/AdminMonitorizare'));
const AdminDocumentUploads = lazy(() => import('@/pages/admin/AdminDocumentUploads'));
const AdminFacturiAbonamente = lazy(() => import('@/pages/admin/AdminFacturiAbonamente'));
const AdminLeaduriFaraPlata = lazy(() => import('@/pages/admin/AdminLeaduriFaraPlata'));
const AdminFacturaAbonamentPrint = lazy(() => import('@/pages/admin/AdminFacturaAbonamentPrint'));
const AdminSettings = lazy(() => import('@/pages/admin/AdminSettings'));
const InviteAcceptPage = lazy(() => import('@/pages/auth/InviteAcceptPage'));
const SetPasswordPage = lazy(() => import('@/pages/auth/SetPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));

const SuspenseFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

/**
 * Routes exposed on admin.primkron.ro. Strictly limited to:
 * - `/` → Index (handles login / role gate / MFA / redirect to /administrare)
 * - `/administrare/*` → AdminLayout + admin pages (saas_admin only)
 * - Shared auth flows (reset password, invite accept, set password)
 *
 * Any other path on this domain bounces back to `/` so dealer URLs cannot
 * be probed against the admin surface.
 */
export const AdminRoutes = () => (
  <Suspense fallback={<SuspenseFallback />}>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/resetare-parola" element={<ResetPasswordPage />} />
      {/* Adresa engleză a stat în mailurile deja trimise — vezi DealerRoutes. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/acceptare-invitatie" element={<InviteAcceptPage />} />
      <Route path="/setare-parola" element={<SetPasswordPage />} />

      <Route element={<ProtectedRoute allowedRoles={['saas_admin']} requireOnboarding={false} />}>
        <Route element={<RequireAdminMfa />}>
          {/* În afara AdminLayout: la imprimare iese doar foaia A4, nu şi bara laterală. */}
          <Route
            path="/administrare/facturi-abonamente/:invoiceId/tiparire"
            element={<AdminFacturaAbonamentPrint />}
          />
          <Route
            path="/administrare/facturi-abonamente/:subscriptionId/previzualizare"
            element={<AdminFacturaAbonamentPrint />}
          />
          <Route element={<AdminLayout />}>
            <Route path="/administrare" element={<AdminDashboard />} />
            <Route path="/administrare/dealeri" element={<AdminDealers />} />
            <Route path="/administrare/dealeri/:id" element={<AdminDealerDetail />} />
            <Route
              path="/administrare/dealeri/:id/membri/:userId"
              element={<AdminMemberDetail />}
            />
            <Route path="/administrare/suport" element={<AdminSupport />} />
            <Route path="/administrare/suport/:id" element={<AdminSupportDetail />} />
            <Route path="/administrare/monitorizare" element={<AdminMonitorizare />} />
            <Route path="/administrare/jurnal-audit" element={<AdminAuditLog />} />
            <Route path="/administrare/documente" element={<AdminDocumentUploads />} />
            <Route path="/administrare/facturi-abonamente" element={<AdminFacturiAbonamente />} />
            <Route path="/administrare/lead-uri" element={<AdminLeaduriFaraPlata />} />
            {/* Rapoarte folded into the Dashboard as a tab; keep the old URL alive. */}
            <Route
              path="/administrare/rapoarte"
              element={<Navigate to="/administrare?tab=reports" replace />}
            />
            <Route path="/administrare/setari" element={<AdminSettings />} />
          </Route>
        </Route>
      </Route>

      {/* Any dealer path on admin subdomain → bounce to root */}
      <Route path="/dashboard" element={<Navigate to="/" replace />} />
      <Route path="/masini/*" element={<Navigate to="/" replace />} />
      <Route path="/clienti/*" element={<Navigate to="/" replace />} />
      <Route path="/pipeline/*" element={<Navigate to="/" replace />} />
      <Route path="/vanzari/*" element={<Navigate to="/" replace />} />
      <Route path="/facturi/*" element={<Navigate to="/" replace />} />
      <Route path="/service/*" element={<Navigate to="/" replace />} />
      <Route path="/documente/*" element={<Navigate to="/" replace />} />
      <Route path="/sarcini/*" element={<Navigate to="/" replace />} />
      <Route path="/test-drive/*" element={<Navigate to="/" replace />} />
      <Route path="/setari/*" element={<Navigate to="/" replace />} />
      <Route path="/configurare" element={<Navigate to="/" replace />} />
      <Route path="/onboarding" element={<Navigate to="/" replace />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);
