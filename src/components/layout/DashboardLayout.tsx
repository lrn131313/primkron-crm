import { SidebarProvider } from '@/components/ui/sidebar';
import { SubscriptionBanner } from '@/components/subscription/SubscriptionBanner';
import { useAuth } from '@/hooks/useAuth';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { AppSidebar } from './AppSidebar';
import { Header } from './Header';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { dealershipId } = useAuth();
  const { data: subscription } = useSubscriptionStatus();

  return (
    <SidebarProvider>
      <div className="flex h-[100dvh] w-full flex-col">
        <Header />
        {subscription && dealershipId && (
          <SubscriptionBanner subscription={subscription} dealershipId={dealershipId} />
        )}
        <div className="flex flex-1 overflow-hidden">
          <AppSidebar />
          <main
            className="flex-1 min-w-0 overflow-auto bg-muted/30 p-3 sm:p-6"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}
          >
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};
