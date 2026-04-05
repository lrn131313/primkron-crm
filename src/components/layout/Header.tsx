import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Car,
  ClipboardList,
  CreditCard,
  FileText,
  LogOut,
  Plus,
  Puzzle,
  Shield,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BranchSelector } from '@/components/layout/BranchSelector';
import { CurrencyToggle } from '@/components/layout/CurrencyToggle';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { NotificationsPopover } from '@/components/notifications/NotificationsPopover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/hooks/useNotifications';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { supabase } from '@/integrations/supabase/client';

export const Header = () => {
  const { profile, role, dealershipId, signOut } = useAuth();
  const navigate = useNavigate();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { data: subscription } = useSubscriptionStatus();

  const isSaasAdmin = role === 'saas_admin';

  // Fetch dealership info - using distinct key to avoid cache collision with full dealership settings
  const { data: dealership } = useQuery({
    queryKey: ['dealership-name', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return null;
      const { data, error } = await supabase
        .from('dealerships')
        .select('company_name')
        .eq('id', dealershipId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!dealershipId,
  });

  // Get unread count from the notifications hook (shared with NotificationsPopover)
  const { unreadCount } = useNotifications();

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getSubscriptionPill = () => {
    if (!subscription || !dealershipId || isSaasAdmin) return null;

    if (subscription.state === 'grace') {
      return (
        <button
          type="button"
          onClick={() => navigate('/setari/plan')}
          className="hidden sm:flex items-center gap-1 rounded-md bg-red-500/90 hover:bg-red-500 text-white text-xs font-medium px-2 py-0.5 whitespace-nowrap transition-colors cursor-pointer"
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Abonament expirat · Reînnoiește
        </button>
      );
    }

    if (subscription.state === 'suspended') {
      return (
        <button
          type="button"
          onClick={() => navigate('/setari/plan')}
          className="hidden sm:flex items-center gap-1 rounded-md bg-orange-500/90 hover:bg-orange-500 text-white text-xs font-medium px-2 py-0.5 whitespace-nowrap transition-colors cursor-pointer"
        >
          <CreditCard className="h-3 w-3 shrink-0" />
          Abonament: plată eșuată · Actualizează
        </button>
      );
    }

    if (
      (subscription.state === 'active' || subscription.state === 'trial') &&
      subscription.daysRemaining !== null &&
      subscription.daysRemaining <= 7
    ) {
      return (
        <button
          type="button"
          onClick={() => navigate('/setari/plan')}
          className="hidden sm:flex items-center gap-1 rounded-md bg-yellow-400/90 hover:bg-yellow-400 text-yellow-950 text-xs font-medium px-2 py-0.5 whitespace-nowrap transition-colors cursor-pointer"
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Abonamentul expiră în {subscription.daysRemaining}{' '}
          {subscription.daysRemaining === 1 ? 'zi' : 'zile'}
        </button>
      );
    }

    return null;
  };

  const getRoleBadge = () => {
    switch (role) {
      case 'owner':
        return <Badge variant="default">Owner</Badge>;
      case 'agent':
        return <Badge variant="secondary">Agent</Badge>;
      case 'saas_admin':
        return <Badge variant="destructive">Admin</Badge>;
      default:
        return null;
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-12 md:h-14 shrink-0 items-center justify-between border-b border-border bg-background px-3 md:px-4">
      <div className="flex items-center gap-2 md:gap-3">
        {/* Mobile menu trigger */}
        <SidebarTrigger className="md:hidden" />

        {/* Separator vizual + Dealership info - hidden on small mobile */}
        {dealership && (
          <div className="hidden sm:flex items-center gap-3 text-xs">
            <span className="font-semibold uppercase tracking-wide truncate max-w-[130px] md:max-w-none">
              {dealership.company_name}
            </span>
            {getSubscriptionPill()}
          </div>
        )}

        {/* Branch selector — shown only when branches exist */}
        {!isSaasAdmin && (
          <div className="hidden sm:flex border-l border-border pl-3 md:pl-4">
            <BranchSelector />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        {/* Currency Toggle */}
        {!isSaasAdmin && <CurrencyToggle />}

        {/* Global Search */}
        {!isSaasAdmin && <GlobalSearch />}

        {/* Quick Actions - only for owner/agent */}
        {!isSaasAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 relative"
                aria-label="Acțiuni rapide"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="w-56">
              <DropdownMenuLabel>Acțiuni rapide</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/masini/nou')}>
                <Car className="mr-2 h-4 w-4" />
                Adaugă mașină
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/clienti/nou')}>
                <UserPlus className="mr-2 h-4 w-4" />
                Adaugă client
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/documente/generator')}>
                <FileText className="mr-2 h-4 w-4" />
                Document nou
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/test-drive/nou')}>
                <CalendarPlus className="mr-2 h-4 w-4" />
                Programează test drive
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/sarcini/nou')}>
                <ClipboardList className="mr-2 h-4 w-4" />
                Task nou
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Notifications - only for owner/agent */}
        {!isSaasAdmin && (
          <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 relative"
                aria-label="Notificări"
              >
                <Bell className="h-4 w-4" />
                {unreadCount != null && unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] text-destructive-foreground">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={12} className="p-0 w-auto">
              <NotificationsPopover onClose={() => setNotificationsOpen(false)} />
            </PopoverContent>
          </Popover>
        )}

        {/* User Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="flex items-center gap-1.5 px-1.5 h-7">
              <Avatar className="h-6 w-6">
                <AvatarImage src={profile?.avatar_url || undefined} />
                <AvatarFallback className="text-[10px]">
                  {profile?.full_name ? getInitials(profile.full_name) : 'U'}
                </AvatarFallback>
              </Avatar>
              <span className="hidden md:block text-xs font-medium">
                {profile?.full_name || 'Utilizator'}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={12} className="w-56">
            <DropdownMenuLabel className="flex items-center justify-between">
              Contul meu
              {getRoleBadge()}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/setari/profil')}>
              <User className="mr-2 h-4 w-4" />
              Profil
            </DropdownMenuItem>
            {isSaasAdmin && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="flex items-center gap-2">
                  <Shield className="h-4 w-4" />
                  Admin Panel
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => navigate('/administrare/dealeri')}>
                  <Users className="mr-2 h-4 w-4" />
                  Gestionare Dealerships
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/administrare/functionalitati')}>
                  <Puzzle className="mr-2 h-4 w-4" />
                  Feature Flags
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut} className="text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              Deconectare
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};
