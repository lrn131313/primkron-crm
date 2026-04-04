import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from 'next-themes';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { OnboardingProvider } from '@/components/auth/OnboardingProvider';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { ProtectedLayout } from '@/components/layout/ProtectedLayout';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CompareProvider } from '@/contexts/CompareContext';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import Index from './pages/Index';
import NotFound from './pages/NotFound';

// Lazy-loaded page components
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminDealers = lazy(() => import('./pages/admin/AdminDealers'));
const AdminDealerDetail = lazy(() => import('./pages/admin/AdminDealerDetail'));
const AdminFeatures = lazy(() => import('./pages/admin/AdminFeatures'));
const AdminAuditLog = lazy(() => import('./pages/admin/AdminAuditLog'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const InviteAcceptPage = lazy(() => import('./pages/auth/InviteAcceptPage'));
const SetPasswordPage = lazy(() => import('./pages/auth/SetPasswordPage'));
const CarDetailPageRoute = lazy(() => import('./pages/cars/CarDetailPageRoute'));
const CarEditPage = lazy(() => import('./pages/cars/CarEditPage'));
const CarFormPage = lazy(() => import('./pages/cars/CarFormPage'));
const CarsIndex = lazy(() => import('./pages/cars/CarsIndex'));
const CompareIndex = lazy(() => import('./pages/compare/CompareIndex'));
const DocumentDetailPage = lazy(() => import('./pages/contracts/DocumentDetailPage'));
const DocumentsGeneratorPage = lazy(() => import('./pages/contracts/DocumentsGeneratorPage'));
const DocumentsLayout = lazy(() => import('./pages/contracts/DocumentsLayout'));
const DocumentsListPage = lazy(() => import('./pages/contracts/DocumentsListPage'));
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
const ProfileSection = lazy(() => import('./pages/settings/sections/ProfileSection'));
const PreferencesSection = lazy(() => import('./pages/settings/sections/PreferencesSection'));
const NotificationsSection = lazy(() => import('./pages/settings/sections/NotificationsSection'));
const SecuritySection = lazy(() => import('./pages/settings/sections/SecuritySection'));
const CompanySection = lazy(() => import('./pages/settings/sections/CompanySection'));
const TeamSection = lazy(() => import('./pages/settings/sections/TeamSection'));
const BranchesSection = lazy(() => import('./pages/settings/sections/BranchesSection'));
const SeriesSection = lazy(() => import('./pages/settings/sections/SeriesSection'));
const AutomationsSection = lazy(() => import('./pages/settings/sections/AutomationsSection'));
const EfacturaSection = lazy(() => import('./pages/settings/sections/EfacturaSection'));
const PlanSection = lazy(() => import('./pages/settings/sections/PlanSection'));
const BillingSection = lazy(() => import('./pages/settings/sections/BillingSection'));
const ReferralSection = lazy(() => import('./pages/settings/sections/ReferralSection'));
const SecurityOrgSection = lazy(() => import('./pages/settings/sections/SecurityOrgSection'));
const ObjectivesSection = lazy(() => import('./pages/settings/sections/ObjectivesSection'));
const PricingPage = lazy(() => import('./pages/pricing/PricingPage'));
const TaskDetailPage = lazy(() => import('./pages/tasks/TaskDetailPage'));
const TaskFormPage = lazy(() => import('./pages/tasks/TaskFormPage'));
const TasksIndex = lazy(() => import('./pages/tasks/TasksIndex'));
const TestDriveDetailPage = lazy(() => import('./pages/test-drives/TestDriveDetailPage'));
const TestDriveFormPage = lazy(() => import('./pages/test-drives/TestDriveFormPage'));
const TestDrivesIndex = lazy(() => import('./pages/test-drives/TestDrivesIndex'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const CalendarTestIndex = lazy(() => import('./pages/calendar/CalendarTestIndex'));
const AlertsIndex = lazy(() => import('./pages/alerts/AlertsIndex'));
const InvoiceDetailPage = lazy(() => import('./pages/invoices/InvoiceDetailPage'));
const InvoicesPage = lazy(() => import('./pages/invoices/InvoicesPage'));
const SalesReportsPage = lazy(() => import('./pages/reports/SalesReportsPage'));
const SaleDetailPage = lazy(() => import('./pages/sales/SaleDetailPage'));
const SaleFormPage = lazy(() => import('./pages/sales/SaleFormPage'));
const SalesIndex = lazy(() => import('./pages/sales/SalesIndex'));
const ServiceDetailPage = lazy(() => import('./pages/service/ServiceDetailPage'));
const ServiceFormPage = lazy(() => import('./pages/service/ServiceFormPage'));
const ServiceIndex = lazy(() => import('./pages/service/ServiceIndex'));
const MessagesPage = lazy(() => import('./pages/messages/MessagesPage'));
const PerformancePage = lazy(() => import('./pages/PerformancePage'));
const SharedCarPage = lazy(() => import('./pages/share/SharedCarPage'));

const queryClient = new QueryClient();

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
            <CompareProvider>
              <TooltipProvider>
                <Sonner />
                <BrowserRouter>
                  <Suspense fallback={<SuspenseFallback />}>
                    <Routes>
                      <Route path="/" element={<Index />} />
                      <Route path="/login" element={<Navigate to="/" replace />} />
                      <Route path="/reset-password" element={<ResetPasswordPage />} />
                      <Route path="/invite-accept" element={<InviteAcceptPage />} />
                      <Route path="/set-password" element={<SetPasswordPage />} />
                      <Route
                        path="/share/car/:token"
                        element={
                          <Suspense fallback={<SuspenseFallback />}>
                            <SharedCarPage />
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
                          <Route path="/admin" element={<AdminDashboard />} />
                          <Route path="/admin/dealers" element={<AdminDealers />} />
                          <Route path="/admin/dealers/:id" element={<AdminDealerDetail />} />
                          <Route path="/admin/features" element={<AdminFeatures />} />
                          <Route path="/admin/audit-log" element={<AdminAuditLog />} />
                          <Route path="/admin/reports" element={<AdminReports />} />
                          <Route path="/admin/settings" element={<AdminSettings />} />
                        </Route>
                      </Route>

                      {/* Protected CRM Routes with shared layout */}
                      <Route
                        element={<ProtectedRoute allowedRoles={['owner', 'agent', 'saas_admin']} />}
                      >
                        <Route element={<ProtectedLayout />}>
                          <Route path="/dashboard" element={<Dashboard />} />
                          <Route path="/cars" element={<CarsIndex />} />
                          <Route path="/cars/new" element={<CarFormPage />} />
                          <Route
                            path="/cars/:id"
                            element={
                              <ErrorBoundary>
                                <CarDetailPageRoute />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/cars/:id/edit" element={<CarEditPage />} />
                          <Route path="/customers" element={<CustomersIndex />} />
                          <Route path="/customers/new" element={<CustomerFormPage />} />
                          <Route
                            path="/customers/:id"
                            element={
                              <ErrorBoundary>
                                <CustomerDetailsPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/customers/:id/edit" element={<CustomerEditPage />} />
                          <Route path="/tasks" element={<TasksIndex />} />
                          <Route path="/tasks/new" element={<TaskFormPage />} />
                          <Route path="/tasks/:id/edit" element={<TaskFormPage />} />
                          <Route
                            path="/tasks/:id"
                            element={
                              <ErrorBoundary>
                                <TaskDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/pipeline" element={<PipelineIndex />} />
                          <Route path="/pipeline/deals/new" element={<DealFormPage />} />
                          <Route path="/pipeline/deals/:id/edit" element={<DealFormPage />} />
                          <Route
                            path="/pipeline/deals/:id"
                            element={
                              <ErrorBoundary>
                                <DealDetailPageRoute />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/test-drives/new" element={<TestDriveFormPage />} />
                          <Route path="/test-drives/:id/edit" element={<TestDriveFormPage />} />
                          <Route
                            path="/test-drives/:id"
                            element={
                              <ErrorBoundary>
                                <TestDriveDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/test-drives" element={<TestDrivesIndex />} />
                          <Route path="/documente" element={<DocumentsLayout />}>
                            <Route index element={<Navigate to="/documente/lista" replace />} />
                            <Route path="lista" element={<DocumentsListPage />} />
                            <Route path="generator" element={<DocumentsGeneratorPage />} />
                          </Route>
                          <Route
                            path="/documente/:id"
                            element={
                              <ErrorBoundary>
                                <DocumentDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/compare" element={<CompareIndex />} />
                          <Route path="/reports" element={<ReportsIndex />} />
                          <Route path="/sales-reports" element={<SalesReportsPage />} />
                          <Route path="/sales" element={<SalesIndex />} />
                          <Route path="/sales/new" element={<SaleFormPage />} />
                          <Route path="/sales/:id/edit" element={<SaleFormPage />} />
                          <Route
                            path="/sales/:id"
                            element={
                              <ErrorBoundary>
                                <SaleDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/facturi" element={<InvoicesPage />} />
                          <Route
                            path="/facturi/:id"
                            element={
                              <ErrorBoundary>
                                <InvoiceDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/service" element={<ServiceIndex />} />
                          <Route path="/service/new" element={<ServiceFormPage />} />
                          <Route
                            path="/service/:id"
                            element={
                              <ErrorBoundary>
                                <ServiceDetailPage />
                              </ErrorBoundary>
                            }
                          />
                          <Route path="/service/:id/edit" element={<ServiceFormPage />} />
                          <Route path="/alerte" element={<AlertsIndex />} />
                          <Route path="/calendar" element={<CalendarTestIndex />} />
                          <Route path="/messages" element={<MessagesPage />} />
                          <Route path="/performanta" element={<PerformancePage />} />

                          {/* Settings — unified with sidebar navigation */}
                          <Route path="/settings" element={<SettingsLayout />}>
                            <Route index element={<Navigate to="/settings/profil" replace />} />
                            <Route path="profil" element={<ProfileSection />} />
                            <Route path="preferinte" element={<PreferencesSection />} />
                            <Route path="notificari" element={<NotificationsSection />} />
                            <Route path="securitate" element={<SecuritySection />} />
                            <Route path="firma" element={<CompanySection />} />
                            <Route path="echipa" element={<TeamSection />} />
                            <Route path="puncte-de-lucru" element={<BranchesSection />} />
                            <Route path="serii" element={<SeriesSection />} />
                            <Route path="automatizari" element={<AutomationsSection />} />
                            <Route path="efactura" element={<EfacturaSection />} />
                            <Route path="plan" element={<PlanSection />} />
                            <Route path="facturare" element={<BillingSection />} />
                            <Route path="recomanda" element={<ReferralSection />} />
                            <Route path="securitate-org" element={<SecurityOrgSection />} />
                            <Route path="obiective" element={<ObjectivesSection />} />
                          </Route>

                          {/* Pricing — separate full page */}
                          <Route path="/planuri" element={<PricingPage />} />

                          {/* Backward-compatible redirects */}
                          <Route
                            path="/profil"
                            element={<Navigate to="/settings/profil" replace />}
                          />
                          <Route path="/cont" element={<Navigate to="/settings/plan" replace />} />
                        </Route>
                      </Route>

                      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </TooltipProvider>
            </CompareProvider>
          </OnboardingProvider>
        </CurrencyProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
