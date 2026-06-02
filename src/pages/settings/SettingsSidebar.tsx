import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  CreditCard,
  FileText,
  Gift,
  HelpCircle,
  Key,
  Plug,
  User,
  Users,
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

export const NAV_ITEMS: NavItem[] = [
  { label: 'Profil', path: '/setari/profil', icon: User },
  { label: 'Cont', path: '/setari/cont', icon: Key },
  { label: 'Firmă', path: '/setari/firma', icon: Building2, ownerOnly: true },
  { label: 'Echipă', path: '/setari/echipa', icon: Users, ownerOnly: true },
  { label: 'Documente', path: '/setari/documente', icon: FileText, ownerOnly: true },
  { label: 'Integrări', path: '/setari/integrari', icon: Plug, ownerOnly: true },
  { label: 'Plan & Facturare', path: '/setari/plan', icon: CreditCard, ownerOnly: true },
  { label: 'Recomandă', path: '/setari/recomanda', icon: Gift, ownerOnly: true },
  { label: 'Ajutor', path: '/setari/ajutor', icon: HelpCircle },
];

function getVisibleItems(isOwner: boolean): NavItem[] {
  return isOwner ? NAV_ITEMS : NAV_ITEMS.filter((i) => !i.ownerOnly);
}

interface SettingsSidebarProps {
  isOwner: boolean;
}

export function SettingsSidebar({ isOwner }: SettingsSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const items = getVisibleItems(isOwner);
  const currentPath = location.pathname;

  return (
    <>
      {/* Desktop sidebar — flat list, Claude.ai style */}
      <nav className="hidden md:block w-56 shrink-0">
        <ul className="space-y-0.5">
          {items.map((item) => {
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
      </nav>

      {/* Mobile select dropdown */}
      <div className="md:hidden">
        <Select value={currentPath} onValueChange={(path) => navigate(path)}>
          <SelectTrigger className="w-full h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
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
