import { Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { FeatureGuard } from '@/components/feature/FeatureGuard';
import { ProtectedLayout } from '@/components/layout/ProtectedLayout';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { adminUrl } from '@/lib/adminHost';
import Index from '@/pages/Index';
import NotFound from '@/pages/NotFound';

// Lazy-loaded dealer pages (same modules as the previous monolithic App.tsx).
const CarDetailsPage = lazy(() => import('@/pages/cars/CarDetailsPage'));
const CarEditPage = lazy(() => import('@/pages/cars/CarEditPage'));
const CarFormPage = lazy(() => import('@/pages/cars/CarFormPage'));
const CarsIndex = lazy(() => import('@/pages/cars/CarsIndex'));
const CompareIndex = lazy(() => import('@/pages/compare/CompareIndex'));
const DocumentDetailPage = lazy(() => import('@/pages/contracts/DocumentDetailPage'));
const DocumentsIndex = lazy(() => import('@/pages/contracts/DocumentsIndex'));
const DocumentFormPage = lazy(() => import('@/pages/contracts/DocumentFormPage'));
const DocumentEditPage = lazy(() => import('@/pages/contracts/DocumentEditPage'));
const CustomerDetailsPage = lazy(() => import('@/pages/customers/CustomerDetailsPage'));
const CustomerEditPage = lazy(() => import('@/pages/customers/CustomerEditPage'));
const CustomerFormPage = lazy(() => import('@/pages/customers/CustomerFormPage'));
const CustomersIndex = lazy(() => import('@/pages/customers/CustomersIndex'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const OnboardingPage = lazy(() => import('@/pages/onboarding/OnboardingPage'));
const DealDetailPageRoute = lazy(() => import('@/pages/pipeline/DealDetailPageRoute'));
const DealFormPage = lazy(() => import('@/pages/pipeline/DealFormPage'));
const PipelineIndex = lazy(() => import('@/pages/pipeline/PipelineIndex'));
const ReportsIndex = lazy(() => import('@/pages/reports/ReportsIndex'));
const SettingsLayout = lazy(() => import('@/pages/settings/SettingsLayout'));
const CompanyEditPage = lazy(() => import('@/pages/settings/CompanyEditPage'));
const FacturaAbonamentPrint = lazy(() => import('@/pages/settings/FacturaAbonamentPrint'));
const ProfileSection = lazy(() => import('@/pages/settings/sections/ProfileSection'));
const SecuritySection = lazy(() => import('@/pages/settings/sections/SecuritySection'));
const CompanySection = lazy(() => import('@/pages/settings/sections/CompanySection'));
const TeamSection = lazy(() => import('@/pages/settings/sections/TeamSection'));
const DocumentsSection = lazy(() => import('@/pages/settings/sections/DocumentsSection'));
const DocumentTemplateEditPage = lazy(() => import('@/pages/settings/DocumentTemplateEditPage'));
const IntegrationsSection = lazy(() => import('@/pages/settings/sections/IntegrationsSection'));
const PlanSection = lazy(() => import('@/pages/settings/sections/PlanSection'));
const AjutorSection = lazy(() => import('@/pages/settings/sections/AjutorSection'));
const PricingPage = lazy(() => import('@/pages/pricing/PricingPage'));
const TaskDetailPage = lazy(() => import('@/pages/tasks/TaskDetailPage'));
const TaskFormPage = lazy(() => import('@/pages/tasks/TaskFormPage'));
const TasksIndex = lazy(() => import('@/pages/tasks/TasksIndex'));
const TestDriveDetailPage = lazy(() => import('@/features/test-drives/pages/TestDriveDetailPage'));
const TestDriveFormPage = lazy(() => import('@/features/test-drives/pages/TestDriveFormPage'));
const TestDrivesIndex = lazy(() => import('@/features/test-drives/pages/TestDrivesIndex'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));
const CalendarTestIndex = lazy(() => import('@/pages/calendar/CalendarTestIndex'));
const AlertsIndex = lazy(() => import('@/pages/alerts/AlertsIndex'));
const InvoiceDetailPage = lazy(() => import('@/pages/invoices/InvoiceDetailPage'));
const InvoicesPage = lazy(() => import('@/pages/invoices/InvoicesPage'));
const SaleDetailPage = lazy(() => import('@/pages/sales/SaleDetailPage'));
const SaleFormPage = lazy(() => import('@/pages/sales/SaleFormPage'));
const SalesIndex = lazy(() => import('@/pages/sales/SalesIndex'));
const ServiceDetailPage = lazy(() => import('@/pages/service/ServiceDetailPage'));
const ServiceFormPage = lazy(() => import('@/pages/service/ServiceFormPage'));
const ServiceIndex = lazy(() => import('@/pages/service/ServiceIndex'));
const MessagesPage = lazy(() => import('@/pages/messages/MessagesPage'));
const SharedCarPage = lazy(() => import('@/pages/share/SharedCarPage'));
const SharedComparePage = lazy(() => import('@/pages/share/SharedComparePage'));

const SuspenseFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

/**
 * When a logged-in saas_admin (or anyone) hits `/administrare/*` on the
 * dealer domain, send them to the admin subdomain instead of 404-ing.
 * Full-page navigation (window.location) is required because the admin
 * surface is hosted on a different origin with isolated localStorage.
 */
const AdministrareCrossDomainRedirect = () => {
  const location = useLocation();
  useEffect(() => {
    window.location.replace(adminUrl(location.pathname + location.search));
  }, [location.pathname, location.search]);
  return <SuspenseFallback />;
};

/**
 * Routes exposed on app.primkron.ro (dealer CRM). All previous
 * `/administrare/*` routes have moved to `admin.primkron.ro`.
 */
export const DealerRoutes = () => (
  <Suspense fallback={<SuspenseFallback />}>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/autentificare" element={<Navigate to="/" replace />} />
      <Route path="/resetare-parola" element={<ResetPasswordPage />} />
      {/* Adresa engleză a stat în mailurile de resetare şi în invitaţiile de
          agent. Linkurile deja trimise trebuie să funcţioneze — altfel omul
          care le deschide mâine ajunge tot la 404. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Admin surface lives on admin.primkron.ro — bounce any stale
          bookmark / deep link to the right origin. */}
      <Route path="/administrare" element={<AdministrareCrossDomainRedirect />} />
      <Route path="/administrare/*" element={<AdministrareCrossDomainRedirect />} />

      <Route
        path="/partajare/masina/:token"
        element={
          <Suspense fallback={<SuspenseFallback />}>
            <SharedCarPage />
          </Suspense>
        }
      />
      <Route
        path="/partajare/comparare/:token"
        element={
          <Suspense fallback={<SuspenseFallback />}>
            <SharedComparePage />
          </Suspense>
        }
      />

      {/* Foaia A4 a facturii de abonament — DINADINS în afara învelişului
          aplicaţiei (`ProtectedLayout`): la imprimare trebuie să iasă doar
          hârtia, nu şi bara laterală. Paza rămâne: acelaşi rol ca ecranul de
          unde se ajunge, `Setări → Plan`, iar baza cere încă o dată acelaşi
          lucru (`can_manage_users` în `factura_mea_de_abonament`) — un ecran
          e o sugestie pentru cine intră pe uşa din faţă. */}
      <Route element={<ProtectedRoute allowedRoles={['owner', 'saas_admin']} />}>
        <Route path="/setari/plan/facturi/:invoiceId" element={<FacturaAbonamentPrint />} />
      </Route>

      {/* Onboarding - Owner only, no onboarding check */}
      <Route element={<ProtectedRoute allowedRoles={['owner']} requireOnboarding={false} />}>
        <Route path="/configurare" element={<OnboardingPage />} />
        {/* Adresa engleză a fost live — filele lăsate deschise şi eventualele
            linkuri trebuie să ajungă unde trebuie, nu în NotFound. */}
        <Route path="/onboarding" element={<Navigate to="/configurare" replace />} />
      </Route>

      {/* Protected CRM Routes with shared layout */}
      <Route element={<ProtectedRoute allowedRoles={['owner', 'agent', 'saas_admin']} />}>
        <Route element={<ProtectedLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/masini" element={<CarsIndex />} />
          <Route path="/masini/nou" element={<CarFormPage />} />
          <Route
            path="/masini/:id"
            element={
              <ErrorBoundary>
                <CarDetailsPage />
              </ErrorBoundary>
            }
          />
          <Route path="/masini/:id/editare" element={<CarEditPage />} />
          <Route path="/clienti" element={<CustomersIndex />} />
          <Route path="/clienti/nou" element={<CustomerFormPage />} />
          <Route
            path="/clienti/:id"
            element={
              <ErrorBoundary>
                <CustomerDetailsPage />
              </ErrorBoundary>
            }
          />
          <Route path="/clienti/:id/editare" element={<CustomerEditPage />} />
          <Route
            path="/sarcini"
            element={
              <FeatureGuard feature="module.tasks">
                <TasksIndex />
              </FeatureGuard>
            }
          />
          <Route
            path="/sarcini/nou"
            element={
              <FeatureGuard feature="module.tasks">
                <TaskFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/sarcini/:id/editare"
            element={
              <FeatureGuard feature="module.tasks">
                <TaskFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/sarcini/:id"
            element={
              <FeatureGuard feature="module.tasks">
                <ErrorBoundary>
                  <TaskDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route path="/pipeline" element={<PipelineIndex />} />
          <Route path="/pipeline/oportunitati/nou" element={<DealFormPage />} />
          <Route path="/pipeline/oportunitati/:id/editare" element={<DealFormPage />} />
          <Route
            path="/pipeline/oportunitati/:id"
            element={
              <ErrorBoundary>
                <DealDetailPageRoute />
              </ErrorBoundary>
            }
          />
          <Route
            path="/test-drive/nou"
            element={
              <FeatureGuard feature="module.test_drive">
                <TestDriveFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/test-drive/:id/editare"
            element={
              <FeatureGuard feature="module.test_drive">
                <TestDriveFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/test-drive/:id"
            element={
              <FeatureGuard feature="module.test_drive">
                <ErrorBoundary>
                  <TestDriveDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route
            path="/test-drive"
            element={
              <FeatureGuard feature="module.test_drive">
                <TestDrivesIndex />
              </FeatureGuard>
            }
          />
          <Route
            path="/documente"
            element={
              <FeatureGuard feature="module.documents">
                <DocumentsIndex />
              </FeatureGuard>
            }
          />
          <Route
            path="/documente/nou"
            element={
              <FeatureGuard feature="module.documents">
                <DocumentFormPage />
              </FeatureGuard>
            }
          />
          <Route path="/documente/lista" element={<Navigate to="/documente" replace />} />
          <Route path="/documente/generator" element={<Navigate to="/documente/nou" replace />} />
          <Route
            path="/documente/:id/editare"
            element={
              <FeatureGuard feature="module.documents">
                <DocumentEditPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/documente/:id"
            element={
              <FeatureGuard feature="module.documents">
                <ErrorBoundary>
                  <DocumentDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route path="/comparare" element={<CompareIndex />} />
          <Route path="/rapoarte" element={<ReportsIndex />} />
          <Route
            path="/rapoarte-vanzari"
            element={<Navigate to="/rapoarte#sales-detail" replace />}
          />
          <Route
            path="/vanzari"
            element={
              <FeatureGuard feature="module.sales">
                <SalesIndex />
              </FeatureGuard>
            }
          />
          <Route
            path="/vanzari/nou"
            element={
              <FeatureGuard feature="module.sales">
                <SaleFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/vanzari/:id/editare"
            element={
              <FeatureGuard feature="module.sales">
                <SaleFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/vanzari/:id"
            element={
              <FeatureGuard feature="module.sales">
                <ErrorBoundary>
                  <SaleDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route
            path="/facturi"
            element={
              <FeatureGuard feature="module.invoices">
                <InvoicesPage />
              </FeatureGuard>
            }
          />
          {/* /facturi/nou removed — invoice creation now happens via the
              sale-picker modal on the /facturi index. */}
          <Route path="/facturi/nou" element={<Navigate to="/facturi" replace />} />
          <Route
            path="/facturi/:id"
            element={
              <FeatureGuard feature="module.invoices">
                <ErrorBoundary>
                  <InvoiceDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route
            path="/service"
            element={
              <FeatureGuard feature="module.service">
                <ServiceIndex />
              </FeatureGuard>
            }
          />
          <Route
            path="/service/nou"
            element={
              <FeatureGuard feature="module.service">
                <ServiceFormPage />
              </FeatureGuard>
            }
          />
          <Route
            path="/service/:id"
            element={
              <FeatureGuard feature="module.service">
                <ErrorBoundary>
                  <ServiceDetailPage />
                </ErrorBoundary>
              </FeatureGuard>
            }
          />
          <Route
            path="/service/:id/editare"
            element={
              <FeatureGuard feature="module.service">
                <ServiceFormPage />
              </FeatureGuard>
            }
          />
          <Route path="/alerte" element={<AlertsIndex />} />
          <Route path="/calendar" element={<CalendarTestIndex />} />
          <Route
            path="/mesaje"
            element={
              <FeatureGuard feature="module.messages">
                <MessagesPage />
              </FeatureGuard>
            }
          />

          {/* Settings — flat 9-tab structure (Claude.ai style) */}
          <Route path="/setari" element={<SettingsLayout />}>
            <Route index element={<Navigate to="/setari/profil" replace />} />
            <Route path="profil" element={<ProfileSection />} />
            <Route path="cont" element={<SecuritySection />} />
            <Route path="firma" element={<CompanySection />} />
            <Route path="echipa" element={<TeamSection />} />
            {/* Setările şabloanelor şi seriilor sunt setările modulului
                Documente (Gold). Fără poartă, un dealer Silver îşi configura
                şabloane pentru un modul pe care nu-l poate deschide. */}
            <Route
              path="documente"
              element={
                <FeatureGuard feature="module.documents">
                  <DocumentsSection />
                </FeatureGuard>
              }
            />
            <Route
              path="documente/sablon/:type"
              element={
                <FeatureGuard feature="module.documents">
                  <DocumentTemplateEditPage />
                </FeatureGuard>
              }
            />
            {/* 🟥 Integrările sunt de Platinum, ca toate celelalte module — dar
                erau singurul ecran fără nicio poartă. Un dealer Silver ajungea
                aici, pornea conectarea la ANAF, îşi scotea stick-ul din seif, îl
                băga în calculator, introducea PIN-ul... şi afla abia la prima
                factură că n-are voie. Lacătul era la barieră, după ce încărcase
                marfa. Geamăn pe server, în `anaf-oauth-init`. */}
            <Route
              path="integrari"
              element={
                <FeatureGuard feature="module.integrations">
                  <IntegrationsSection />
                </FeatureGuard>
              }
            />
            <Route path="automatizari" element={<Navigate to="/setari/integrari" replace />} />
            <Route path="plan" element={<PlanSection />} />
            <Route path="ajutor" element={<AjutorSection />} />

            {/* Redirects from the old 16-tab structure */}
            <Route path="notificari" element={<Navigate to="/setari/profil" replace />} />
            <Route path="securitate" element={<Navigate to="/setari/cont" replace />} />
            <Route path="puncte-de-lucru" element={<Navigate to="/setari/echipa" replace />} />
            <Route path="serii" element={<Navigate to="/setari/documente" replace />} />
            <Route path="efactura" element={<Navigate to="/setari/integrari" replace />} />
            <Route path="facturare" element={<Navigate to="/setari/plan" replace />} />
            <Route path="securitate-org" element={<Navigate to="/setari/firma" replace />} />
            <Route path="linkuri-partajate" element={<Navigate to="/setari/integrari" replace />} />
          </Route>

          {/* Pricing — separate full page */}
          <Route path="/planuri" element={<PricingPage />} />

          {/* Settings sub-pages outside SettingsLayout (full-screen forms).

              🟥 Scos din învelişul `SettingsLayout` înseamnă şi scos de sub
              paza lui: acolo trăieşte redirecţia pentru adresele „doar ale
              patronului". Un agent care scria adresa cu mâna ajungea pe
              formularul complet al firmei — CUI, IBAN-uri, seria şi numărul
              buletinului reprezentantului. Butonul lipsea din meniu, dar un
              buton care lipseşte nu e o încuietoare.

              Proba: `src/routes/__tests__/agentulNuAjungeLaSetarileFirmei.test.tsx`
              plimbă arborele real de rute şi cere o pază pentru fiecare adresă
              de sub un prefix de patron. */}
          <Route element={<ProtectedRoute allowedRoles={['owner', 'saas_admin']} />}>
            <Route path="/setari/firma/editeaza" element={<CompanyEditPage />} />
          </Route>

          {/* Backward-compatible redirects */}
          <Route path="/profil" element={<Navigate to="/setari/profil" replace />} />
          <Route path="/cont" element={<Navigate to="/setari/plan" replace />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);
