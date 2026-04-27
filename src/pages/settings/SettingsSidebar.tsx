import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Building2,
  CreditCard,
  FileText,
  Gift,
  GitBranchPlus,
  Globe,
  Key,
  Link2,
  MapPin,
  Palette,
  Receipt,
  Shield,
  Target,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
}

interface NavGroup {
  title: string;
  ownerOnly?: boolean;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Personal',
    items: [
      { label: 'Profil', path: '/setari/profil', icon: User },
      { label: 'Preferințe', path: '/setari/preferinte', icon: Globe },
      { label: 'Notificări', path: '/setari/notificari', icon: Bell },
      { label: 'Securitate', path: '/setari/securitate', icon: Key },
    ],
  },
  {
    title: 'Companie',
    ownerOnly: true,
    items: [
      { label: 'Firmă & Branding', path: '/setari/firma', icon: Building2, ownerOnly: true },
      { label: 'Echipă', path: '/setari/echipa', icon: Users, ownerOnly: true },
      {
        label: 'Puncte de lucru',
        path: '/setari/puncte-de-lucru',
        icon: MapPin,
        ownerOnly: true,
      },
      { label: 'Serii documente', path: '/setari/serii', icon: FileText, ownerOnly: true },
      { label: 'Automatizări', path: '/setari/automatizari', icon: Zap, ownerOnly: true },
      { label: 'e-Factura', path: '/setari/efactura', icon: Receipt, ownerOnly: true },
      { label: 'Securitate Org.', path: '/setari/securitate-org', icon: Shield, ownerOnly: true },
      { label: 'Obiective', path: '/setari/obiective', icon: Target, ownerOnly: true },
      { label: 'Pipeline', path: '/setari/pipeline', icon: GitBranchPlus, ownerOnly: true },
      {
        label: 'Linkuri partajate',
        path: '/setari/linkuri-partajate',
        icon: Link2,
        ownerOnly: true,
      },
    ],
  },
  {
    title: 'Abonament',
    ownerOnly: true,
    items: [
      { label: 'Plan & Utilizare', path: '/setari/plan', icon: CreditCard, ownerOnly: true },
      { label: 'Facturare', path: '/setari/facturare', icon: Palette, ownerOnly: true },
      { label: 'Recomandă', path: '/setari/recomanda', icon: Gift, ownerOnly: true },
    ],
  },
];

function getVisibleGroups(isOwner: boolean): NavGroup[] {
  if (isOwner) return NAV_GROUPS;
  return NAV_GROUPS.filter((g) => !g.ownerOnly).map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.ownerOnly),
  }));
}

function getAllVisibleItems(isOwner: boolean): NavItem[] {
  return getVisibleGroups(isOwner).flatMap((g) => g.items);
}

interface SettingsSidebarProps {
  isOwner: boolean;
}

export function SettingsSidebar({ isOwner }: SettingsSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const groups = getVisibleGroups(isOwner);
  const allItems = getAllVisibleItems(isOwner);

  const currentPath = location.pathname;

  return (
    <>
      {/* Desktop sidebar */}
      <nav className="hidden md:block w-56 shrink-0 space-y-6">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = currentPath === item.path;
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      onClick={() => navigate(item.path)}
                      className={cn(
                        'flex items-center gap-2.5 w-full rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Mobile select dropdown */}
      <div className="md:hidden">
        <Select value={currentPath} onValueChange={(path) => navigate(path)}>
          <SelectTrigger className="w-full h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {allItems.map((item) => (
              <SelectItem key={item.path} value={item.path}>
                <span className="flex items-center gap-2">
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
