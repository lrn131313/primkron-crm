import {
  BarChart3,
  Calendar,
  Car,
  CarFront,
  CheckSquare,
  FileText,
  GitCompareArrows,
  HandCoins,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Receipt,
  Settings,
  ShieldAlert,
  Sun,
  Target,
  Users,
  Wrench,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLocation } from 'react-router-dom';
import { NavLink } from '@/components/NavLink';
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
import { useAuth } from '@/hooks/useAuth';
import { useEmailUnread } from '@/hooks/useEmailThreads';
import { useTeamUnread } from '@/hooks/useTeamUnread';

// PRINCIPAL
const principalItems = [
  { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard },
  { title: 'Calendar', url: '/calendar', icon: Calendar },
  { title: 'Clienți', url: '/customers', icon: Users },
  { title: 'Inventar', url: '/cars', icon: Car },
  { title: 'Comparare', url: '/compare', icon: GitCompareArrows },
  { title: 'Alerte ITP/RCA', url: '/alerte', icon: ShieldAlert },
];

// VÂNZĂRI
const salesItems = [
  { title: 'Lead-uri', url: '/pipeline', icon: Target },
  { title: 'Vânzări', url: '/sales', icon: HandCoins },
  { title: 'Test Drive', url: '/test-drives', icon: CarFront },
  { title: 'Facturi', url: '/facturi', icon: Receipt },
  { title: 'Documente', url: '/documente', icon: FileText },
  { title: 'Rapoarte Vânzări', url: '/sales-reports', icon: BarChart3 },
];

// SERVICE
const serviceItems = [{ title: 'Service', url: '/service', icon: Wrench }];

// COMUNICARE
const comunicareItems = [{ title: 'Mesaje', icon: MessageSquare, url: '/messages' }];

// ADMIN
const adminItems = [
  { title: 'Task-uri', url: '/tasks', icon: CheckSquare },
  { title: 'Rapoarte', url: '/reports', icon: BarChart3 },
  { title: 'Setări', url: '/settings', icon: Settings },
];

export const AppSidebar = () => {
  const { theme, setTheme } = useTheme();
  const { state, setOpen } = useSidebar();
  const location = useLocation();
  const { role, dealershipId } = useAuth();
  const { totalUnread } = useTeamUnread();
  const { unreadCount: emailUnread } = useEmailUnread(dealershipId || undefined);
  const combinedUnread = totalUnread + emailUnread;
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

  const renderNavItems = (items: typeof principalItems) =>
    items.map((item) => {
      const disabled = 'disabled' in item && item.disabled;
      return (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton
            asChild
            isActive={isActive(item.url)}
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
                to={item.url}
                className="flex items-center gap-3"
                activeClassName="bg-accent text-accent-foreground"
                onClick={handleNavClick}
              >
                <item.icon className="h-[22px] w-[22px]" />
                <span className="font-medium">{item.title}</span>
              </NavLink>
            )}
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    });

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <SidebarTrigger />
          {!collapsed && (
            <span className="text-[10px] text-muted-foreground/70 lg:hidden">Închide meniul</span>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        {/* PRINCIPAL */}
        <SidebarGroup>
          <SidebarGroupLabel>Principal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(principalItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* VÂNZĂRI */}
        <SidebarGroup>
          <SidebarGroupLabel>Vânzări</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(salesItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* SERVICE */}
        <SidebarGroup>
          <SidebarGroupLabel>Service</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderNavItems(serviceItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* COMUNICARE */}
        <SidebarGroup>
          <SidebarGroupLabel>Comunicare</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive('/messages')} tooltip="Mesaje">
                  <NavLink
                    to="/messages"
                    className="flex items-center gap-3"
                    activeClassName="bg-accent text-accent-foreground"
                    onClick={handleNavClick}
                  >
                    <MessageSquare className="h-[22px] w-[22px]" />
                    <span className="font-medium flex-1">Mesaje</span>
                    {combinedUnread > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                        {combinedUnread > 99 ? '99+' : combinedUnread}
                      </span>
                    )}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* ADMIN — owner + agent only */}
        {(role === 'owner' || role === 'agent') && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {renderNavItems(adminItems)}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={(e) => {
                      e.stopPropagation();
                      setTheme(theme === 'dark' ? 'light' : 'dark');
                    }}
                    tooltip={theme === 'dark' ? 'Mod Luminos' : 'Mod Întunecat'}
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-[22px] w-[22px]" />
                    ) : (
                      <Moon className="h-[22px] w-[22px]" />
                    )}
                    <span className="font-medium">
                      {theme === 'dark' ? 'Mod Luminos' : 'Mod Întunecat'}
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t px-4 py-3">
        {!collapsed && (
          <p className="text-[11px] text-muted-foreground text-center">
            &copy; {new Date().getFullYear()} Primkron
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
};
