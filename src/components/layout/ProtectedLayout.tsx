import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { SidebarProvider } from '@/components/ui/sidebar';
import { SubscriptionBanner } from '@/components/subscription/SubscriptionBanner';
import { useAuth } from '@/hooks/useAuth';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { AppSidebar } from './AppSidebar';
import { Header } from './Header';

export const ProtectedLayout = () => {
  const { dealershipId } = useAuth();
  const { data: subscription } = useSubscriptionStatus();

  return (
    <SidebarProvider defaultOpen={false}>
      <div className="fixed inset-0 flex w-full flex-col overflow-hidden">
        <Header />
        {subscription && dealershipId && (
          <SubscriptionBanner subscription={subscription} dealershipId={dealershipId} />
        )}
        <div className="flex flex-1 overflow-hidden">
          <AppSidebar />
          <main
            className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 md:px-6 md:pt-6 md:pb-6"
            style={{
              scrollbarGutter: 'stable',
              paddingBottom: 'max(3rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
            }}
          >
            <div className="animate-in fade-in duration-300 ease-out fill-mode-both">
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center py-32">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};
