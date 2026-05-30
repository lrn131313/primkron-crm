import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { CommandPalette } from '@/components/admin/CommandPalette';
import { AdminSidebar } from '@/components/layout/AdminSidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

export const AdminLayout = () => {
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
    <SidebarProvider defaultOpen>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <div className="fixed inset-0 flex w-full overflow-hidden">
        <AdminSidebar onOpenPalette={() => setPaletteOpen(true)} />
        <main
          className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 pb-3 md:px-6 md:pt-6 md:pb-6"
          style={{ scrollbarGutter: 'stable' }}
        >
          <div className="min-h-full flex flex-col">
            <Outlet />
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
};
