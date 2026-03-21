import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { NAV_GROUPS, SettingsSidebar } from './SettingsSidebar';

// Derive owner-only paths from NAV_GROUPS (single source of truth)
const OWNER_ONLY_PATHS = NAV_GROUPS.flatMap((g) =>
  g.ownerOnly ? g.items.map((i) => i.path) : g.items.filter((i) => i.ownerOnly).map((i) => i.path)
);

const SettingsLayout = () => {
  const { role, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isOwner = role === 'owner' || role === 'saas_admin';

  // Redirect non-owner from owner-only routes (prefix match for nested routes)
  if (
    !isOwner &&
    OWNER_ONLY_PATHS.some(
      (path) => location.pathname === path || location.pathname.startsWith(`${path}/`)
    )
  ) {
    return <Navigate to="/settings/profil" replace />;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Setări</h1>
        <p className="text-sm text-muted-foreground">
          Configurează profilul, preferințele și setările platformei.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <SettingsSidebar isOwner={isOwner} />
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default SettingsLayout;
