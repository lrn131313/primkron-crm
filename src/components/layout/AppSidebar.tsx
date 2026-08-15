import {
  BarChart3,
  Calendar,
  Car,
  CarFront,
  CheckSquare,
  ChevronsUpDown,
  CreditCard,
  FileText,
  GitCompareArrows,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Moon,
  Receipt,
  Settings,
  ShieldAlert,
  Sun,
  Target,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLocation, useNavigate } from 'react-router-dom';
import logoDark from '@/assets/logos/logo-crown-dark.png';
import logoLight from '@/assets/logos/logo-crown-new.png';
import { LockedBadge } from '@/components/feature/LockedBadge';
import { NavLink } from '@/components/NavLink';
import { getInitials } from '@/components/settings/shared-utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import { useAuth } from '@/hooks/useAuth';
import { useTeamUnread } from '@/hooks/useTeamUnread';
import type { FeatureKey } from '@/lib/featurePlans';
import { preincarcaPagina } from '@/routes/preincarcarePagini';

type NavItem = {
  title: string;
  url: string;
  icon: typeof LayoutDashboard;
  feature?: FeatureKey;
  /**
   * Cifra din dreapta intrării. Deocamdată una singură: mesajele necitite.
   *
   * 🟥 „Mesaje" a stat 30 de rânduri scrise separat, în afara listei, doar ca
   * să-şi poată pune bulina. Copia aia a rămas în urmă: intrarea nu apărea în
   * lista pe care o citeşte restul codului, aşa că preîncărcarea paginilor a
   * sărit-o din prima zi. Cu un câmp în plus, toate intrările trec prin
   * ACELAŞI randator — deci ce se repară pentru una se repară pentru toate.
   */
  insigna?: 'mesaje-necitite';
};

// WORKSPACE — daily-work entries (Task-uri requires owner/agent role)
const workspaceItems: NavItem[] = [
  { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard },
  { title: 'Calendar', url: '/calendar', icon: Calendar },
];

const workspaceItemsRoleGated: NavItem[] = [
  { title: 'Task-uri', url: '/sarcini', icon: CheckSquare, feature: 'module.tasks' },
];

// „Mesaje" stă singur fiindcă vine DUPĂ intrarea care depinde de rol.
const messageItems: NavItem[] = [
  {
    title: 'Mesaje',
    url: '/mesaje',
    icon: MessageSquare,
    feature: 'module.messages',
    insigna: 'mesaje-necitite',
  },
];

// CLIENȚI — customer record (cross-cutting, standalone)
const customerItems: NavItem[] = [{ title: 'Clienți', url: '/clienti', icon: Users }];

// VÂNZĂRI — sales funnel (Lead → Test Drive → Sale → Invoice → Document)
const salesItems: NavItem[] = [
  { title: 'Lead-uri', url: '/pipeline', icon: Target },
  { title: 'Test Drive', url: '/test-drive', icon: Car, feature: 'module.test_drive' },
  { title: 'Vânzări', url: '/vanzari', icon: HandCoins, feature: 'module.sales' },
  { title: 'Facturi', url: '/facturi', icon: Receipt, feature: 'module.invoices' },
  { title: 'Documente', url: '/documente', icon: FileText, feature: 'module.documents' },
];

// INVENTAR — stock + compliance
const inventoryItems: NavItem[] = [
  { title: 'Stoc', url: '/masini', icon: CarFront },
  { title: 'Comparare', url: '/comparare', icon: GitCompareArrows },
  { title: 'Alerte ITP/RCA', url: '/alerte', icon: ShieldAlert },
];

// SERVICE — workshop ops
const serviceItems: NavItem[] = [
  { title: 'Service', url: '/service', icon: Wrench, feature: 'module.service' },
];

// ANALIZE — single Rapoarte entry (Vânzări reports merged as a tab inside)
const analyticsItems: NavItem[] = [{ title: 'Rapoarte', url: '/rapoarte', icon: BarChart3 }];

export const AppSidebar = () => {
  const { setTheme, resolvedTheme } = useTheme();
  const { state, setOpen } = useSidebar();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, role, signOut } = useAuth();
  const { totalUnread } = useTeamUnread();
  const { allowed: allowedFeatures } = useAllowedFeatures();
  const collapsed = state === 'collapsed';

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const handleNavClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    if (state === 'collapsed') {
      setOpen(false);
    }
  };

  const renderNavItems = (items: NavItem[]) =>
    items.map((item) => {
      const disabled = 'disabled' in item && Boolean((item as { disabled?: boolean }).disabled);
      const locked = !!item.feature && !allowedFeatures.has(item.feature);
      const linkTarget = locked
        ? `/planuri?highlight=${encodeURIComponent(item.feature as string)}`
        : item.url;
      return (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton
            asChild
            isActive={!locked && isActive(item.url)}
            disabled={disabled}
            tooltip={item.title}
          >
            {disabled ? (
              <span className="flex items-center gap-3 opacity-40 cursor-not-allowed">
                <item.icon className="h-[22px] w-[22px]" />
                <span className="font-medium">{item.title}</span>
              </span>
            ) : (
              <NavLink
                to={linkTarget}
                className={`flex items-center gap-3${locked ? ' opacity-60' : ''}`}
                activeClassName="bg-accent text-accent-foreground"
                onClick={handleNavClick}
                // Codul modulului se aduce cât timp mouse-ul e încă pe drum
                // spre apăsare. Măsurat: prima trecere pe „Stoc" dura 1747 ms
                // de ecran gol, fiindcă pachetul se cerea abia la clic. Vezi
                // `preincarcarePagini.ts`.
                //
                // `onFocus` e pentru cine navighează cu Tab, `onTouchStart`
                // pentru telefon — acolo nu există „trecere cu mouse-ul", dar
                // între atingere şi ridicarea degetului tot trec ~100 ms.
                onMouseEnter={() => preincarcaPagina(linkTarget)}
                onFocus={() => preincarcaPagina(linkTarget)}
                onTouchStart={() => preincarcaPagina(linkTarget)}
              >
                <item.icon className="h-[22px] w-[22px]" />
                <span className="font-medium flex-1">{item.title}</span>
                {locked ? (
                  <LockedBadge size="sm" />
                ) : (
                  item.insigna === 'mesaje-necitite' &&
                  totalUnread > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                      {totalUnread > 99 ? '99+' : totalUnread}
                    </span>
                  )
                )}
              </NavLink>
            )}
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    });

  const roleLabel =
    role === 'owner' ? 'Proprietar' : role === 'saas_admin' ? 'SaaS Admin' : 'Agent';

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="border-b p-0 gap-0">
        {collapsed ? (
          // Collapsed: logo → toggle on hover
          <div className="group relative flex h-12 md:h-14 w-full items-center justify-center">
            <img
              src={resolvedTheme === 'dark' ? logoDark : logoLight}
              alt="PrimKron"
              className="h-7 w-auto max-w-[40px] object-contain transition-opacity duration-150 group-hover:opacity-0"
            />
            <SidebarTrigger className="absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          </div>
        ) : (
          // Expanded: logo + wordmark left, trigger right
          <div className="flex h-12 md:h-14 w-full items-center justify-between px-3">
            <div className="flex items-center gap-2">
              <img
                src={resolvedTheme === 'dark' ? logoDark : logoLight}
                alt="PrimKron"
                className="h-8 w-auto object-contain"
              />
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-sm font-normal tracking-wide leading-none text-foreground/80"
              >
                PrimKron
              </span>
            </div>
            <SidebarTrigger />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        {/* WORKSPACE */}
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {renderNavItems(workspaceItems)}
              {(role === 'owner' || role === 'agent') && renderNavItems(workspaceItemsRoleGated)}
              {renderNavItems(messageItems)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* CLIENȚI — customer record (cross-cutting) */}
        <SidebarGroup>
          <SidebarGroupLabel>Clienți</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(customerItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* FLUX VÂNZĂRI — sales funnel (group label distinct from inner "Vânzări" item) */}
        <SidebarGroup>
          <SidebarGroupLabel>Flux Vânzări</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(salesItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* INVENTAR */}
        <SidebarGroup>
          <SidebarGroupLabel>Stoc</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(inventoryItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* SERVICE */}
        <SidebarGroup>
          <SidebarGroupLabel>Service</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(serviceItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* ANALIZE — owner + agent only */}
        {(role === 'owner' || role === 'agent') && (
          <SidebarGroup>
            <SidebarGroupLabel>Analize</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{renderNavItems(analyticsItems)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
                  tooltip={profile?.full_name || 'Contul meu'}
                >
                  <Avatar className="h-8 w-8 rounded-md">
                    <AvatarImage src={profile?.avatar_url || undefined} />
                    <AvatarFallback className="rounded-md bg-primary/10 text-primary text-xs">
                      {getInitials(profile?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {profile?.full_name || 'Utilizator'}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-md"
                side={collapsed ? 'right' : 'top'}
                align="start"
                sideOffset={4}
              >
                <DropdownMenuItem onClick={() => navigate('/setari/profil')}>
                  <User className="mr-2 h-4 w-4" />
                  Profil
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/setari')}>
                  <Settings className="mr-2 h-4 w-4" />
                  Setări
                </DropdownMenuItem>
                {(role === 'owner' || role === 'saas_admin') && (
                  <DropdownMenuItem onClick={() => navigate('/setari/plan')}>
                    <CreditCard className="mr-2 h-4 w-4" />
                    Plan & Utilizare
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                >
                  {resolvedTheme === 'dark' ? (
                    <Sun className="mr-2 h-4 w-4" />
                  ) : (
                    <Moon className="mr-2 h-4 w-4" />
                  )}
                  {resolvedTheme === 'dark' ? 'Mod Luminos' : 'Mod Întunecat'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()} className="text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  Deconectare
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};
