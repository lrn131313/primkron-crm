import {
  BarChart3,
  Building2,
  Cog,
  FileText,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Settings,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const navItems = [
  { title: 'Dashboard', url: '/admin', icon: LayoutDashboard },
  { title: 'Dealeri', url: '/administrare/dealers', icon: Building2 },
  { title: 'Documente', url: '/administrare/documente', icon: FileText },
  { title: 'Funcționalități', url: '/administrare/features', icon: Settings },
  { title: 'Audit Log', url: '/administrare/audit-log', icon: ScrollText },
  { title: 'Rapoarte', url: '/administrare/reports', icon: BarChart3 },
  { title: 'Setări', url: '/administrare/settings', icon: Cog },
];

export const AdminLayout = () => {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="font-bold text-lg">PrimKron Admin</span>
            <nav className="flex items-center gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.url}
                  to={item.url}
                  end={item.url === '/admin'}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    )
                  }
                >
                  <item.icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{item.title}</span>
                </NavLink>
              ))}
            </nav>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} title="Delogare">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>
      <main className="container mx-auto p-4 md:p-6">
        <Outlet />
      </main>
    </div>
  );
};
