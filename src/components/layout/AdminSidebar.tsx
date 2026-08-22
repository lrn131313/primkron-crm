import {
  Activity,
  Building2,
  ChevronsUpDown,
  Cog,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Moon,
  ReceiptText,
  ScrollText,
  Search,
  Settings,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLocation } from 'react-router-dom';
import logoDark from '@/assets/logos/logo-crown-dark.png';
import logoLight from '@/assets/logos/logo-crown-new.png';
import { NavLink } from '@/components/NavLink';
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
import { useAuth } from '@/hooks/useAuth';

type AdminNavItem = { title: string; url: string; icon: typeof LayoutDashboard };

// Platform-correct command-palette hint: ⌘K on macOS, Ctrl K elsewhere.
// (AdminLayout's keyboard handler already accepts both metaKey and ctrlKey.)
const SHORTCUT_HINT =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform) ? '⌘K' : 'Ctrl K';

const workspaceItems: AdminNavItem[] = [
  { title: 'Dashboard', url: '/administrare', icon: LayoutDashboard },
];
const dealerItems: AdminNavItem[] = [
  { title: 'Dealeri', url: '/administrare/dealeri', icon: Building2 },
  { title: 'Documente', url: '/administrare/documente', icon: FileText },
  { title: 'Facturi abonamente', url: '/administrare/facturi-abonamente', icon: ReceiptText },
  { title: 'Lead-uri', url: '/administrare/lead-uri', icon: UserPlus },
];
const opsItems: AdminNavItem[] = [
  { title: 'Suport', url: '/administrare/suport', icon: LifeBuoy },
  { title: 'Anunțuri', url: '/administrare/anunturi', icon: Megaphone },
  { title: 'Monitorizare', url: '/administrare/monitorizare', icon: Activity },
  { title: 'Audit Log', url: '/administrare/jurnal-audit', icon: ScrollText },
  { title: 'Setări', url: '/administrare/setari', icon: Cog },
];

export const AdminSidebar = ({ onOpenPalette }: { onOpenPalette: () => void }) => {
  const { setTheme, resolvedTheme } = useTheme();
  const { state } = useSidebar();
  const location = useLocation();
  const { signOut } = useAuth();
  const collapsed = state === 'collapsed';

  // `/administrare` is an exact match (else it'd match every sub-route);
  // others match prefix.
  const isActive = (path: string) =>
    path === '/administrare'
      ? location.pathname === path
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const renderItems = (items: AdminNavItem[]) =>
    items.map((item) => (
      <SidebarMenuItem key={item.url}>
        <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
          <NavLink
            to={item.url}
            className="flex items-center gap-3"
            activeClassName="bg-accent text-accent-foreground"
          >
            <item.icon className="h-[22px] w-[22px]" />
            <span className="font-medium flex-1">{item.title}</span>
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ));

  // The shared Sidebar primitive hardcodes `top-12 md:top-14` + a matching
  // short height to slot beneath the dealer CRM's top <Header/>. Admin has no
  // top header, so we override those to pin the panel to the viewport top at
  // full height (tailwind-merge keeps these last-wins classes).
  return (
    <Sidebar collapsible="icon" className="border-r top-0 h-svh md:top-0 md:h-svh">
      <SidebarHeader className="border-b p-0 gap-0">
        {collapsed ? (
          <div className="group relative flex h-12 md:h-14 w-full items-center justify-center">
            <img
              src={resolvedTheme === 'dark' ? logoDark : logoLight}
              alt="PrimKron Admin"
              className="h-7 w-auto max-w-[40px] object-contain transition-opacity duration-150 group-hover:opacity-0"
            />
            <SidebarTrigger className="absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          </div>
        ) : (
          <div className="flex h-12 md:h-14 w-full items-center justify-between px-3">
            <div className="flex items-center gap-2">
              <img
                src={resolvedTheme === 'dark' ? logoDark : logoLight}
                alt="PrimKron Admin"
                className="h-8 w-auto object-contain"
              />
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-sm font-normal tracking-wide leading-none text-foreground/80"
              >
                PrimKron Admin
              </span>
            </div>
            <SidebarTrigger />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(workspaceItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Dealeri</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(dealerItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Operare</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(opsItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenPalette} tooltip={`Caută (${SHORTCUT_HINT})`}>
              <Search className="h-[22px] w-[22px]" />
              <span className="font-medium flex-1">Caută…</span>
              <kbd className="ml-auto inline-flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {SHORTCUT_HINT}
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton tooltip="Cont admin">
                  <Settings className="h-[22px] w-[22px]" />
                  <span className="font-medium flex-1">Cont admin</span>
                  <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-48 rounded-md"
                side={collapsed ? 'right' : 'top'}
                align="start"
                sideOffset={4}
              >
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
                  Delogare
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};
