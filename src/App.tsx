import { ThemeProvider } from "next-themes";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { OnboardingProvider } from "@/components/auth/OnboardingProvider";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { CompareProvider } from "@/contexts/CompareContext";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import CarsIndex from "./pages/cars/CarsIndex";
import CarFormPage from "./pages/cars/CarFormPage";
import CarDetailPageRoute from "./pages/cars/CarDetailPageRoute";
import CustomersIndex from "./pages/customers/CustomersIndex";
import CustomerDetailsPage from "./pages/customers/CustomerDetailsPage";
import CustomerFormPage from "./pages/customers/CustomerFormPage";
import TasksIndex from "./pages/tasks/TasksIndex";
import TaskFormPage from "./pages/tasks/TaskFormPage";
import TaskDetailPage from "./pages/tasks/TaskDetailPage";
import PipelineIndex from "./pages/pipeline/PipelineIndex";
import DealFormPage from "./pages/pipeline/DealFormPage";
import DealDetailPageRoute from "./pages/pipeline/DealDetailPageRoute";
import ContractsIndex from "./pages/contracts/ContractsIndex";
import TestDrivesIndex from "./pages/test-drives/TestDrivesIndex";
import TestDriveFormPage from "./pages/test-drives/TestDriveFormPage";
import TestDriveDetailPage from "./pages/test-drives/TestDriveDetailPage";
import SettingsIndex from "./pages/settings/SettingsIndex";
import CompareIndex from "./pages/compare/CompareIndex";
import ReportsIndex from "./pages/reports/ReportsIndex";
import OnboardingPage from "./pages/onboarding/OnboardingPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminDealers from "./pages/admin/AdminDealers";
import AdminFeatures from "./pages/admin/AdminFeatures";
import { lazy, Suspense } from "react";

const AdminDealerDetail = lazy(() => import("./pages/admin/AdminDealerDetail"));
const AdminAuditLog = lazy(() => import("./pages/admin/AdminAuditLog"));
const AdminReports = lazy(() => import("./pages/admin/AdminReports"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
import CalendarTestIndex from "./pages/calendar/CalendarTestIndex";
import ServiceIndex from "./pages/service/ServiceIndex";
import ServiceFormPage from "./pages/service/ServiceFormPage";
import ServiceDetailPage from "./pages/service/ServiceDetailPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import NotFound from "./pages/NotFound";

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
                <Route path="/" element={<Index />} />
                <Route path="/login" element={<Navigate to="/" replace />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                {/* Onboarding - Owner only, no onboarding check */}
                <Route element={<ProtectedRoute allowedRoles={['owner']} requireOnboarding={false} />}>
                  <Route path="/onboarding" element={<OnboardingPage />} />
                </Route>

                {/* Admin - SaaS Admin only */}
                <Route element={<ProtectedRoute allowedRoles={['saas_admin']} requireOnboarding={false} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin" element={<AdminDashboard />} />
                    <Route path="/admin/dealers" element={<AdminDealers />} />
                    <Route path="/admin/dealers/:id" element={<Suspense fallback={<div />}><AdminDealerDetail /></Suspense>} />
                    <Route path="/admin/features" element={<AdminFeatures />} />
                    <Route path="/admin/audit-log" element={<Suspense fallback={<div />}><AdminAuditLog /></Suspense>} />
                    <Route path="/admin/reports" element={<Suspense fallback={<div />}><AdminReports /></Suspense>} />
                    <Route path="/admin/settings" element={<Suspense fallback={<div />}><AdminSettings /></Suspense>} />
                  </Route>
                </Route>

                {/* Protected CRM Routes with shared layout */}
                <Route element={<ProtectedRoute allowedRoles={['owner', 'agent', 'mechanic', 'saas_admin']} />}>
                  <Route element={<ProtectedLayout />}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/cars" element={<CarsIndex />} />
                    <Route path="/cars/new" element={<CarFormPage />} />
                    <Route path="/cars/:id" element={<CarDetailPageRoute />} />
                    <Route path="/cars/:id/edit" element={<CarFormPage />} />
                    <Route path="/customers" element={<CustomersIndex />} />
                    <Route path="/customers/new" element={<CustomerFormPage />} />
                    <Route path="/customers/:id" element={<CustomerDetailsPage />} />
                    <Route path="/customers/:id/edit" element={<CustomerDetailsPage />} />
                    <Route path="/tasks" element={<TasksIndex />} />
                    <Route path="/tasks/new" element={<TaskFormPage />} />
                    <Route path="/tasks/:id/edit" element={<TaskFormPage />} />
                    <Route path="/tasks/:id" element={<TaskDetailPage />} />
                    <Route path="/pipeline" element={<PipelineIndex />} />
                    <Route path="/pipeline/deals/new" element={<DealFormPage />} />
                    <Route path="/pipeline/deals/:id/edit" element={<DealFormPage />} />
                    <Route path="/pipeline/deals/:id" element={<DealDetailPageRoute />} />
                    <Route path="/test-drives/new" element={<TestDriveFormPage />} />
                    <Route path="/test-drives/:id/edit" element={<TestDriveFormPage />} />
                    <Route path="/test-drives/:id" element={<TestDriveDetailPage />} />
                    <Route path="/test-drives" element={<TestDrivesIndex />} />
                    <Route path="/documente" element={<ContractsIndex />} />
                    <Route path="/compare" element={<CompareIndex />} />
                    <Route path="/reports" element={<ReportsIndex />} />
                    <Route path="/service" element={<ServiceIndex />} />
                    <Route path="/service/new" element={<ServiceFormPage />} />
                    <Route path="/service/:id" element={<ServiceDetailPage />} />
                    <Route path="/service/:id/edit" element={<ServiceFormPage />} />
                    <Route path="/calendar" element={<CalendarTestIndex />} />
                  </Route>
                </Route>

                {/* Settings - Owner and Agent only (SaaS admins use admin panel) */}
                <Route element={<ProtectedRoute allowedRoles={['owner', 'agent']} />}>
                  <Route element={<ProtectedLayout />}>
                    <Route path="/settings" element={<SettingsIndex />} />
                  </Route>
                </Route>

                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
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
