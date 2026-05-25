import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from 'next-themes';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { OnboardingProvider } from '@/components/auth/OnboardingProvider';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { FeatureGuard } from '@/components/feature/FeatureGuard';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { ProtectedLayout } from '@/components/layout/ProtectedLayout';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import Index from './pages/Index';
import NotFound from './pages/NotFound';

// Lazy-loaded page components
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminDealers = lazy(() => import('./pages/admin/AdminDealers'));
const AdminDealerDetail = lazy(() => import('./pages/admin/AdminDealerDetail'));
const AdminFeatures = lazy(() => import('./pages/admin/AdminFeatures'));
const AdminAuditLog = lazy(() => import('./pages/admin/AdminAuditLog'));
const AdminDocumentUploads = lazy(() => import('./pages/admin/AdminDocumentUploads'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const InviteAcceptPage = lazy(() => import('./pages/auth/InviteAcceptPage'));
const SetPasswordPage = lazy(() => import('./pages/auth/SetPasswordPage'));
const CarDetailsPage = lazy(() => import('./pages/cars/CarDetailsPage'));
const CarEditPage = lazy(() => import('./pages/cars/CarEditPage'));
const CarFormPage = lazy(() => import('./pages/cars/CarFormPage'));
const CarsIndex = lazy(() => import('./pages/cars/CarsIndex'));
const CompareIndex = lazy(() => import('./pages/compare/CompareIndex'));
const DocumentDetailPage = lazy(() => import('./pages/contracts/DocumentDetailPage'));
const DocumentsIndex = lazy(() => import('./pages/contracts/DocumentsIndex'));
const DocumentFormPage = lazy(() => import('./pages/contracts/DocumentFormPage'));
const DocumentEditPage = lazy(() => import('./pages/contracts/DocumentEditPage'));
const CustomerDetailsPage = lazy(() => import('./pages/customers/CustomerDetailsPage'));
const CustomerEditPage = lazy(() => import('./pages/customers/CustomerEditPage'));
const CustomerFormPage = lazy(() => import('./pages/customers/CustomerFormPage'));
const CustomersIndex = lazy(() => import('./pages/customers/CustomersIndex'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const OnboardingPage = lazy(() => import('./pages/onboarding/OnboardingPage'));
const DealDetailPageRoute = lazy(() => import('./pages/pipeline/DealDetailPageRoute'));
const DealFormPage = lazy(() => import('./pages/pipeline/DealFormPage'));
const PipelineIndex = lazy(() => import('./pages/pipeline/PipelineIndex'));
const ReportsIndex = lazy(() => import('./pages/reports/ReportsIndex'));
const SettingsLayout = lazy(() => import('./pages/settings/SettingsLayout'));
const CompanyEditPage = lazy(() => import('./pages/settings/CompanyEditPage'));
const ProfileSection = lazy(() => import('./pages/settings/sections/ProfileSection'));
const SecuritySection = lazy(() => import('./pages/settings/sections/SecuritySection'));
const CompanySection = lazy(() => import('./pages/settings/sections/CompanySection'));
const TeamSection = lazy(() => import('./pages/settings/sections/TeamSection'));
const DocumentsSection = lazy(() => import('./pages/settings/sections/DocumentsSection'));
const DocumentTemplateEditPage = lazy(() => import('./pages/settings/DocumentTemplateEditPage'));
const IntegrationsSection = lazy(() => import('./pages/settings/sections/IntegrationsSection'));
const AutomationsSection = lazy(() => import('./pages/settings/sections/AutomationsSection'));
const PlanSection = lazy(() => import('./pages/settings/sections/PlanSection'));
const ReferralSection = lazy(() => import('./pages/settings/sections/ReferralSection'));
const PricingPage = lazy(() => import('./pages/pricing/PricingPage'));
const TaskDetailPage = lazy(() => import('./pages/tasks/TaskDetailPage'));
const TaskFormPage = lazy(() => import('./pages/tasks/TaskFormPage'));
const TasksIndex = lazy(() => import('./pages/tasks/TasksIndex'));
const TestDriveDetailPage = lazy(() => import('./features/test-drives/pages/TestDriveDetailPage'));
const TestDriveFormPage = lazy(() => import('./features/test-drives/pages/TestDriveFormPage'));
const TestDrivesIndex = lazy(() => import('./features/test-drives/pages/TestDrivesIndex'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const CalendarTestIndex = lazy(() => import('./pages/calendar/CalendarTestIndex'));
const AlertsIndex = lazy(() => import('./pages/alerts/AlertsIndex'));
const InvoiceDetailPage = lazy(() => import('./pages/invoices/InvoiceDetailPage'));
const InvoicesPage = lazy(() => import('./pages/invoices/InvoicesPage'));
const SaleDetailPage = lazy(() => import('./pages/sales/SaleDetailPage'));
const SaleFormPage = lazy(() => import('./pages/sales/SaleFormPage'));
const SalesIndex = lazy(() => import('./pages/sales/SalesIndex'));
const ServiceDetailPage = lazy(() => import('./pages/service/ServiceDetailPage'));
const ServiceFormPage = lazy(() => import('./pages/service/ServiceFormPage'));
const ServiceIndex = lazy(() => import('./pages/service/ServiceIndex'));
const MessagesPage = lazy(() => import('./pages/messages/MessagesPage'));
const SharedCarPage = lazy(() => import('./pages/share/SharedCarPage'));
const SharedComparePage = lazy(() => import('./pages/share/SharedComparePage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      const message = error instanceof Error ? error.message : 'Eroare la încărcarea datelor.';
      toast.error(message);
    },
  }),
});

const SuspenseFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CurrencyProvider>
          <OnboardingProvider>
            <TooltipProvider>
              <Sonner />
              <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <Suspense fallback={<SuspenseFallback />}>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/autentificare" element={<Navigate to="/" replace />} />
                    <Route path="/resetare-parola" element={<ResetPasswordPage />} />
                    <Route path="/acceptare-invitatie" element={<InviteAcceptPage />} />
                    <Route path="/setare-parola" element={<SetPasswordPage />} />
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

                    {/* Onboarding - Owner only, no onboarding check */}
                    <Route
                      element={
                        <ProtectedRoute allowedRoles={['owner']} requireOnboarding={false} />
                      }
                    >
                      <Route path="/onboarding" element={<OnboardingPage />} />
                    </Route>

                    {/* Admin - SaaS Admin only */}
                    <Route
                      element={
                        <ProtectedRoute allowedRoles={['saas_admin']} requireOnboarding={false} />
                      }
                    >
                      <Route element={<AdminLayout />}>
                        <Route path="/administrare" element={<AdminDashboard />} />
                        <Route path="/administrare/dealeri" element={<AdminDealers />} />
                        <Route path="/administrare/dealeri/:id" element={<AdminDealerDetail />} />
                        <Route path="/administrare/functionalitati" element={<AdminFeatures />} />
                        <Route path="/administrare/jurnal-audit" element={<AdminAuditLog />} />
                        <Route path="/administrare/documente" element={<AdminDocumentUploads />} />
                        <Route path="/administrare/rapoarte" element={<AdminReports />} />
                        <Route path="/administrare/setari" element={<AdminSettings />} />
                      </Route>
                    </Route>

                    {/* Protected CRM Routes with shared layout */}
                    <Route
                      element={<ProtectedRoute allowedRoles={['owner', 'agent', 'saas_admin']} />}
                    >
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
                        <Route
                          path="/pipeline/oportunitati/:id/editare"
                          element={<DealFormPage />}
                        />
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
                        <Route
                          path="/documente/lista"
                          element={<Navigate to="/documente" replace />}
                        />
                        <Route
                          path="/documente/generator"
                          element={<Navigate to="/documente/nou" replace />}
                        />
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
                            sale-picker modal on the /facturi index. Stale deep-links
                            bounce back to the index, where the user can pick a sale. */}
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
                          <Route path="documente" element={<DocumentsSection />} />
                          <Route
                            path="documente/sablon/:type"
                            element={<DocumentTemplateEditPage />}
                          />
                          <Route path="integrari" element={<IntegrationsSection />} />
                          <Route path="automatizari" element={<AutomationsSection />} />
                          <Route path="plan" element={<PlanSection />} />
                          <Route path="recomanda" element={<ReferralSection />} />

                          {/* Redirects from the old 16-tab structure */}
                          <Route
                            path="notificari"
                            element={<Navigate to="/setari/profil" replace />}
                          />
                          <Route
                            path="securitate"
                            element={<Navigate to="/setari/cont" replace />}
                          />
                          <Route
                            path="puncte-de-lucru"
                            element={<Navigate to="/setari/echipa" replace />}
                          />
                          <Route
                            path="serii"
                            element={<Navigate to="/setari/documente" replace />}
                          />
                          <Route
                            path="efactura"
                            element={<Navigate to="/setari/integrari" replace />}
                          />
                          <Route
                            path="facturare"
                            element={<Navigate to="/setari/plan" replace />}
                          />
                          <Route
                            path="securitate-org"
                            element={<Navigate to="/setari/firma" replace />}
                          />
                          <Route
                            path="linkuri-partajate"
                            element={<Navigate to="/setari/automatizari" replace />}
                          />
                        </Route>

                        {/* Pricing — separate full page */}
                        <Route path="/planuri" element={<PricingPage />} />

                        {/* Settings sub-pages outside SettingsLayout (full-screen forms) */}
                        <Route path="/setari/firma/editeaza" element={<CompanyEditPage />} />

                        {/* Backward-compatible redirects */}
                        <Route path="/profil" element={<Navigate to="/setari/profil" replace />} />
                        <Route path="/cont" element={<Navigate to="/setari/plan" replace />} />
                      </Route>
                    </Route>

                    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </TooltipProvider>
          </OnboardingProvider>
        </CurrencyProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
