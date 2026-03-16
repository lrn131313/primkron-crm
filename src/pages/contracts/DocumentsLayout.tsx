import { FilePlus, FileText } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function DocumentsLayout() {
  const location = useLocation();

  // Redirect /documente to /documente/lista
  if (location.pathname === '/documente') {
    return <Navigate to="/documente/lista" replace />;
  }

  const tabs = [
    { to: '/documente/lista', label: 'Lista Documente', icon: FileText },
    { to: '/documente/generator', label: 'Generare', icon: FilePlus },
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Documente</h1>
          <p className="text-sm text-muted-foreground">
            Gestioneaz&#x103; documentele de v&#xe2;nzare &#x219;i actele fiscale.
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex gap-1 border-b">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
              )
            }
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* Route content */}
      <Outlet />
    </div>
  );
}
