import {
  BarChart3,
  Building2,
  Cog,
  FileText,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Search,
  Settings,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { CommandPalette } from '@/components/admin/CommandPalette';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const navItems = [
  { title: 'Dashboard', url: '/administrare', icon: LayoutDashboard },
  { title: 'Dealeri', url: '/administrare/dealeri', icon: Building2 },
  { title: 'Documente', url: '/administrare/documente', icon: FileText },
  { title: 'Funcționalități', url: '/administrare/functionalitati', icon: Settings },
  { title: 'Audit Log', url: '/administrare/jurnal-audit', icon: ScrollText },
  { title: 'Rapoarte', url: '/administrare/rapoarte', icon: BarChart3 },
  { title: 'Setări', url: '/administrare/setari', icon: Cog },
];

export const AdminLayout = () => {
  const { signOut } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Global ⌘K / Ctrl+K shortcut to toggle the command palette.
  // preventDefault only when the chord matches so plain typing in forms is untouched.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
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
                  <item.icon aria-hidden="true" className="h-4 w-4" />
                  <span className="hidden sm:inline">{item.title}</span>
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPaletteOpen(true)}
              className="hidden md:inline-flex items-center gap-2 text-muted-foreground"
              title="Deschide paleta de comenzi (Ctrl+K)"
            >
              <Search aria-hidden="true" className="h-4 w-4" />
              <span className="text-xs">Caută...</span>
              <kbd className="ml-2 inline-flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                <span className="text-[11px]">⌘</span>K
              </kbd>
            </Button>
            <Button variant="ghost" size="icon" onClick={signOut} title="Delogare">
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="container mx-auto p-4 md:p-6">
        <Outlet />
      </main>
    </div>
  );
};
