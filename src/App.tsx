import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { BrowserRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { OnboardingProvider } from '@/components/auth/OnboardingProvider';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { isAdminSubdomain } from '@/lib/adminHost';
import { randulNuMaiExista } from '@/lib/erori';
import { AdminRoutes } from '@/routes/AdminRoutes';
import { DealerRoutes } from '@/routes/DealerRoutes';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      // „Rândul nu mai există" nu e o defecțiune, e un răspuns — și apărea ca
      // anunț roșu chiar după o ștergere reușită. Se tace DOAR cazul ăsta;
      // orice altă interogare picată strigă mai departe. Paginile de detaliu au
      // deja starea lor pentru rând lipsă. Vezi `src/lib/erori.ts`.
      if (randulNuMaiExista(error)) return;
      const message = error instanceof Error ? error.message : 'Eroare la încărcarea datelor.';
      toast.error(message);
    },
  }),
});

const App = () => {
  // Host-based routing — admin.primkron.ro renders the SaaS admin surface,
  // app.primkron.ro renders the dealer CRM. Branches once at mount (the
  // hostname does not change without a full page navigation, which would
  // re-evaluate this anyway).
  const adminSurface = isAdminSubdomain();

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <CurrencyProvider>
            <OnboardingProvider>
              <TooltipProvider>
                <Sonner />
                <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                  {adminSurface ? <AdminRoutes /> : <DealerRoutes />}
                </BrowserRouter>
              </TooltipProvider>
            </OnboardingProvider>
          </CurrencyProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
};

export default App;
