import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminDealers from './pages/admin/AdminDealers';
import AdminFeatures from './pages/admin/AdminFeatures';
import CarDetailPageRoute from './pages/cars/CarDetailPageRoute';
import CarFormPage from './pages/cars/CarFormPage';
import CarsIndex from './pages/cars/CarsIndex';
import CompareIndex from './pages/compare/CompareIndex';
import DocumentDetailPage from './pages/contracts/DocumentDetailPage';
import DocumentsGeneratorPage from './pages/contracts/DocumentsGeneratorPage';
import DocumentsLayout from './pages/contracts/DocumentsLayout';
import DocumentsListPage from './pages/contracts/DocumentsListPage';
import CustomerDetailsPage from './pages/customers/CustomerDetailsPage';
import CustomerFormPage from './pages/customers/CustomerFormPage';
import CustomersIndex from './pages/customers/CustomersIndex';
import Dashboard from './pages/Dashboard';
import Index from './pages/Index';
import OnboardingPage from './pages/onboarding/OnboardingPage';
import DealDetailPageRoute from './pages/pipeline/DealDetailPageRoute';
import DealFormPage from './pages/pipeline/DealFormPage';
import PipelineIndex from './pages/pipeline/PipelineIndex';
import ReportsIndex from './pages/reports/ReportsIndex';
import SettingsIndex from './pages/settings/SettingsIndex';
import TaskDetailPage from './pages/tasks/TaskDetailPage';
import TaskFormPage from './pages/tasks/TaskFormPage';
import TasksIndex from './pages/tasks/TasksIndex';
import TestDriveDetailPage from './pages/test-drives/TestDriveDetailPage';
import TestDriveFormPage from './pages/test-drives/TestDriveFormPage';
import TestDrivesIndex from './pages/test-drives/TestDrivesIndex';

const AdminDealerDetail = lazy(() => import('./pages/admin/AdminDealerDetail'));
const AdminAuditLog = lazy(() => import('./pages/admin/AdminAuditLog'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));

import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import CalendarTestIndex from './pages/calendar/CalendarTestIndex';
import AlertsPage from './pages/cars/AlertsPage';
import InvoiceDetailPage from './pages/invoices/InvoiceDetailPage';
import InvoicesPage from './pages/invoices/InvoicesPage';
import NotFound from './pages/NotFound';
import SalesReportsPage from './pages/reports/SalesReportsPage';
import SaleDetailPage from './pages/sales/SaleDetailPage';
import SalesIndex from './pages/sales/SalesIndex';
import ServiceDetailPage from './pages/service/ServiceDetailPage';
import ServiceFormPage from './pages/service/ServiceFormPage';
import ServiceIndex from './pages/service/ServiceIndex';

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <OnboardingProvider>
          <CompareProvider>
            <TooltipProvider>
              <Sonner />
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={ <ErrorBoundary><Index /></ErrorBoundary>} />
                  <Route path="/login" element={ <ErrorBoundary><Navigate to="/" replace /></ErrorBoundary>} />
                  <Route path="/reset-password" element={ <ErrorBoundary><ResetPasswordPage /></ErrorBoundary>} />

                  {/* Onboarding - Owner only, no onboarding check */}
                  <Route
                    element={ <ErrorBoundary><ProtectedRoute allowedRoles={['owner']} requireOnboarding={false} /></ErrorBoundary>}
                  >
                    <Route path="/onboarding" element={ <ErrorBoundary><OnboardingPage /></ErrorBoundary>} />
                  </Route>

                  {/* Admin - SaaS Admin only */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['saas_admin']} requireOnboarding={false} />
                    }
                  >
                    <Route element={ <ErrorBoundary><AdminLayout /></ErrorBoundary>}>
                      <Route path="/admin" element={ <ErrorBoundary><AdminDashboard /></ErrorBoundary>} />
                      <Route path="/admin/dealers" element={ <ErrorBoundary><AdminDealers /></ErrorBoundary>} />
                      <Route
                        path="/admin/dealers/:id"
                        element={
                          <Suspense fallback={<div /></ErrorBoundary>}>
                            <AdminDealerDetail />
                          </Suspense>
                        }
                      />
                      <Route path="/admin/features" element={ <ErrorBoundary><AdminFeatures /></ErrorBoundary>} />
                      <Route
                        path="/admin/audit-log"
                        element={
                          <Suspense fallback={<div /></ErrorBoundary>}>
                            <AdminAuditLog />
                          </Suspense>
                        }
                      />
                      <Route
                        path="/admin/reports"
                        element={
                          <Suspense fallback={<div /></ErrorBoundary>}>
                            <AdminReports />
                          </Suspense>
                        }
                      />
                      <Route
                        path="/admin/settings"
                        element={
                          <Suspense fallback={<div /></ErrorBoundary>}>
                            <AdminSettings />
                          </Suspense>
                        }
                      />
                    </Route>
                  </Route>

                  {/* Protected CRM Routes with shared layout */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['owner', 'agent', 'mechanic', 'saas_admin']} />
                    }
                  >
                    <Route element={ <ErrorBoundary><ProtectedLayout /></ErrorBoundary>}>
                      <Route path="/dashboard" element={ <ErrorBoundary><Dashboard /></ErrorBoundary>} />
                      <Route path="/cars" element={ <ErrorBoundary><CarsIndex /></ErrorBoundary>} />
                      <Route path="/cars/new" element={ <ErrorBoundary><CarFormPage /></ErrorBoundary>} />
                      <Route
                        path="/cars/:id"
                        element={
                          <ErrorBoundary>
                            <CarDetailPageRoute />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/cars/:id/edit" element={ <ErrorBoundary><CarFormPage /></ErrorBoundary>} />
                      <Route path="/customers" element={ <ErrorBoundary><CustomersIndex /></ErrorBoundary>} />
                      <Route path="/customers/new" element={ <ErrorBoundary><CustomerFormPage /></ErrorBoundary>} />
                      <Route
                        path="/customers/:id"
                        element={
                          <ErrorBoundary>
                            <CustomerDetailsPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/customers/:id/edit" element={ <ErrorBoundary><CustomerDetailsPage /></ErrorBoundary>} />
                      <Route path="/tasks" element={ <ErrorBoundary><TasksIndex /></ErrorBoundary>} />
                      <Route path="/tasks/new" element={ <ErrorBoundary><TaskFormPage /></ErrorBoundary>} />
                      <Route path="/tasks/:id/edit" element={ <ErrorBoundary><TaskFormPage /></ErrorBoundary>} />
                      <Route
                        path="/tasks/:id"
                        element={
                          <ErrorBoundary>
                            <TaskDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/pipeline" element={ <ErrorBoundary><PipelineIndex /></ErrorBoundary>} />
                      <Route path="/pipeline/deals/new" element={ <ErrorBoundary><DealFormPage /></ErrorBoundary>} />
                      <Route path="/pipeline/deals/:id/edit" element={ <ErrorBoundary><DealFormPage /></ErrorBoundary>} />
                      <Route
                        path="/pipeline/deals/:id"
                        element={
                          <ErrorBoundary>
                            <DealDetailPageRoute />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/test-drives/new" element={ <ErrorBoundary><TestDriveFormPage /></ErrorBoundary>} />
                      <Route path="/test-drives/:id/edit" element={ <ErrorBoundary><TestDriveFormPage /></ErrorBoundary>} />
                      <Route
                        path="/test-drives/:id"
                        element={
                          <ErrorBoundary>
                            <TestDriveDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/test-drives" element={ <ErrorBoundary><TestDrivesIndex /></ErrorBoundary>} />
                      <Route path="/documente" element={ <ErrorBoundary><DocumentsLayout /></ErrorBoundary>}>
                        <Route index element={ <ErrorBoundary><Navigate to="/documente/lista" replace /></ErrorBoundary>} />
                        <Route path="lista" element={ <ErrorBoundary><DocumentsListPage /></ErrorBoundary>} />
                        <Route path="generator" element={ <ErrorBoundary><DocumentsGeneratorPage /></ErrorBoundary>} />
                      </Route>
                      <Route
                        path="/documente/:id"
                        element={
                          <ErrorBoundary>
                            <DocumentDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/compare" element={ <ErrorBoundary><CompareIndex /></ErrorBoundary>} />
                      <Route path="/reports" element={ <ErrorBoundary><ReportsIndex /></ErrorBoundary>} />
                      <Route path="/sales-reports" element={ <ErrorBoundary><SalesReportsPage /></ErrorBoundary>} />
                      <Route path="/sales" element={ <ErrorBoundary><SalesIndex /></ErrorBoundary>} />
                      <Route
                        path="/sales/:id"
                        element={
                          <ErrorBoundary>
                            <SaleDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/facturi" element={ <ErrorBoundary><InvoicesPage /></ErrorBoundary>} />
                      <Route
                        path="/facturi/:id"
                        element={
                          <ErrorBoundary>
                            <InvoiceDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/service" element={ <ErrorBoundary><ServiceIndex /></ErrorBoundary>} />
                      <Route path="/service/new" element={ <ErrorBoundary><ServiceFormPage /></ErrorBoundary>} />
                      <Route
                        path="/service/:id"
                        element={
                          <ErrorBoundary>
                            <ServiceDetailPage />
                          </ErrorBoundary>
                        }
                      />
                      <Route path="/service/:id/edit" element={ <ErrorBoundary><ServiceFormPage /></ErrorBoundary>} />
                      <Route path="/alerte" element={ <ErrorBoundary><AlertsPage /></ErrorBoundary>} />
                      <Route path="/calendar" element={ <ErrorBoundary><CalendarTestIndex /></ErrorBoundary>} />
                    </Route>
                  </Route>

                  {/* Settings - Owner and Agent only (SaaS admins use admin panel) */}
                  <Route element={ <ErrorBoundary><ProtectedRoute allowedRoles={['owner', 'agent']} /></ErrorBoundary>}>
                    <Route element={ <ErrorBoundary><ProtectedLayout /></ErrorBoundary>}>
                      <Route path="/settings" element={ <ErrorBoundary><SettingsIndex /></ErrorBoundary>} />
                    </Route>
                  </Route>

                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={ <ErrorBoundary><NotFound /></ErrorBoundary>} />
                </Routes>
              </BrowserRouter>
            </TooltipProvider>
          </CompareProvider>
        </OnboardingProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
