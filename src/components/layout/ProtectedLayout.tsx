import { Outlet } from 'react-router-dom';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from './AppSidebar';
import { Header } from './Header';

export const ProtectedLayout = () => {
  return (
    <SidebarProvider defaultOpen={false}>
      <div className="fixed inset-0 flex w-full flex-col overflow-hidden">
        <Header />
        <div className="flex flex-1 overflow-hidden">
          <AppSidebar />
          <main
            className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 md:px-6 md:pt-6 md:pb-6"
            style={{
              scrollbarGutter: 'stable',
              paddingBottom: 'max(3rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
            }}
          >
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};
