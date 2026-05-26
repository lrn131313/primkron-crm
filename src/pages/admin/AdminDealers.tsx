import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Car,
  CheckCircle,
  Clock,
  Loader2,
  Mail,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  type DealerWithAccess,
  useAdminActivate,
  useAdminChangePlan,
  useAdminDeactivate,
  useAdminDealers,
  useAdminExtend,
  useDeleteDealership,
} from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';
import { AdminInvitesTab } from './AdminInvitesTab';
import { InviteDealershipDialog } from './InviteDealershipDialog';

// ─── Status Badge ──────────────────────────────────────────────────────────────

function SubscriptionStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'trial':
      return (
        <Badge variant="outline" className="border-yellow-500 text-yellow-700 dark:text-yellow-400">
          Trial
        </Badge>
      );
    case 'active':
      return (
        <Badge variant="outline" className="border-green-500 text-green-700 dark:text-green-400">
          Activ
        </Badge>
      );
    case 'suspended':
      return (
        <Badge variant="outline" className="border-orange-500 text-orange-700 dark:text-orange-400">
          Suspendat
        </Badge>
      );
    case 'expired':
      return (
        <Badge variant="outline" className="border-red-500 text-red-700 dark:text-red-400">
          Expirat
        </Badge>
      );
    case 'grace':
      return (
        <Badge variant="outline" className="border-red-500 text-red-700 dark:text-red-400">
          Perioadă de grație
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
          {status}
        </Badge>
      );
  }
}

// ─── Plan Label Helper ─────────────────────────────────────────────────────────

const PLAN_LABELS: Record<string, string> = {
  basic: 'Basic',
  premium: 'Premium',
  enterprise: 'Enterprise',
};

// ─── Main Component ────────────────────────────────────────────────────────────

export default function AdminDealers() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { data: dealers = [], isLoading } = useAdminDealers();
  const adminActivate = useAdminActivate();
  const adminExtend = useAdminExtend();
  const adminChangePlan = useAdminChangePlan();
  const adminDeactivate = useAdminDeactivate();
  const deleteDealership = useDeleteDealership();

  const [search, setSearch] = useState('');
  const [showInviteDialog, setShowInviteDialog] = useState(false);

  // Override reason (shared across all dialogs)
  const [overrideReason, setOverrideReason] = useState('');

  // Activate dialog state
  const [activateDialog, setActivateDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });
  const [activatePlan, setActivatePlan] = useState('basic');
  const [activateDays, setActivateDays] = useState(30);

  // Extend dialog state
  const [extendDialog, setExtendDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });
  const [extendDays, setExtendDays] = useState(30);

  // Change plan dialog state
  const [changePlanDialog, setChangePlanDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });
  const [newPlanCode, setNewPlanCode] = useState('basic');

  // Deactivate dialog state
  const [deactivateDialog, setDeactivateDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });

  // Delete dialog state
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });
  const [confirmName, setConfirmName] = useState('');

  // Guard: Only saas_admin can access
  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  const filteredDealers = useMemo(() => {
    if (!search.trim()) return dealers;
    const term = search.toLowerCase().trim();
    return dealers.filter(
      (d) =>
        d.company_name?.toLowerCase().includes(term) ||
        d.email?.toLowerCase().includes(term) ||
        d.owner_email?.toLowerCase().includes(term)
    );
  }, [dealers, search]);

  const inactiveDealers = useMemo(
    () =>
      filteredDealers.filter((d) => !d.subscription || ['expired'].includes(d.subscription.status)),
    [filteredDealers]
  );

  const activeDealers = useMemo(
    () =>
      filteredDealers.filter(
        (d) =>
          d.subscription &&
          ['trial', 'active', 'suspended', 'grace'].includes(d.subscription.status)
      ),
    [filteredDealers]
  );

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const openActivateDialog = (dealer: DealerWithAccess) => {
    setActivateDialog({ open: true, dealer });
    setActivatePlan('basic');
    setActivateDays(30);
    setOverrideReason('');
  };

  const handleActivate = () => {
    if (!activateDialog.dealer) return;
    if (!activateDialog.dealer.owner_id) {
      toast.error('Dealership-ul nu are un owner valid.');
      return;
    }
    adminActivate.mutate(
      {
        userId: activateDialog.dealer.owner_id,
        planCode: activatePlan,
        durationDays: activateDays,
        reason: overrideReason.trim() || undefined,
        dealerName: activateDialog.dealer.company_name,
      },
      {
        onSettled: () => {
          setActivateDialog({ open: false, dealer: null });
          setOverrideReason('');
        },
      }
    );
  };

  const openExtendDialog = (dealer: DealerWithAccess) => {
    setExtendDialog({ open: true, dealer });
    setExtendDays(30);
    setOverrideReason('');
  };

  const handleExtend = () => {
    if (!extendDialog.dealer) return;
    adminExtend.mutate(
      {
        dealershipId: extendDialog.dealer.id,
        days: extendDays,
        reason: overrideReason.trim() || undefined,
        dealerName: extendDialog.dealer.company_name,
      },
      {
        onSettled: () => {
          setExtendDialog({ open: false, dealer: null });
          setOverrideReason('');
        },
      }
    );
  };

  const openChangePlanDialog = (dealer: DealerWithAccess) => {
    setChangePlanDialog({ open: true, dealer });
    setNewPlanCode(dealer.subscription?.plan_code || 'basic');
    setOverrideReason('');
  };

  const handleChangePlan = () => {
    if (!changePlanDialog.dealer) return;
    adminChangePlan.mutate(
      {
        dealershipId: changePlanDialog.dealer.id,
        planCode: newPlanCode,
        reason: overrideReason.trim() || undefined,
        dealerName: changePlanDialog.dealer.company_name,
      },
      {
        onSettled: () => {
          setChangePlanDialog({ open: false, dealer: null });
          setOverrideReason('');
        },
      }
    );
  };

  const openDeactivateDialog = (dealer: DealerWithAccess) => {
    setDeactivateDialog({ open: true, dealer });
    setOverrideReason('');
  };

  const handleDeactivate = () => {
    if (!deactivateDialog.dealer) return;
    adminDeactivate.mutate(
      {
        dealershipId: deactivateDialog.dealer.id,
        reason: overrideReason.trim() || undefined,
        dealerName: deactivateDialog.dealer.company_name,
      },
      {
        onSettled: () => {
          setDeactivateDialog({ open: false, dealer: null });
          setOverrideReason('');
        },
      }
    );
  };

  const openDeleteDialog = (dealer: DealerWithAccess) => {
    setDeleteDialog({ open: true, dealer });
    setConfirmName('');
    setOverrideReason('');
  };

  const handleDeleteDealership = async () => {
    if (!deleteDialog.dealer || confirmName.trim() !== deleteDialog.dealer.company_name.trim()) {
      return;
    }
    await deleteDealership.mutateAsync({
      dealershipId: deleteDialog.dealer.id,
      companyName: deleteDialog.dealer.company_name,
      reason: overrideReason.trim() || undefined,
    });
    setDeleteDialog({ open: false, dealer: null });
    setConfirmName('');
    setOverrideReason('');
  };

  if (role !== 'saas_admin' && !authLoading) {
    return null;
  }

  // ─── Render Helpers ────────────────────────────────────────────────────────

  const renderInactiveRow = (dealer: DealerWithAccess) => (
    <div
      key={dealer.id}
      className="flex items-center justify-between p-3 rounded-md border bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800 hover:bg-amber-100/50 dark:hover:bg-amber-950/50 transition-colors"
    >
      <div className="space-y-1 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="font-medium truncate">{dealer.company_name}</span>
          {dealer.subscription?.status === 'expired' && (
            <SubscriptionStatusBadge status="expired" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Mail className="h-3 w-3" />
            {dealer.owner_email || dealer.email}
          </span>
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {format(new Date(dealer.created_at), 'dd MMM yyyy', { locale: ro })}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 ml-3">
        <Button size="sm" onClick={() => openActivateDialog(dealer)}>
          Activează
        </Button>
        <Button variant="destructive" size="sm" onClick={() => openDeleteDialog(dealer)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  const renderActiveRow = (dealer: DealerWithAccess) => (
    <div
      key={dealer.id}
      className="flex items-center justify-between p-3 rounded-md border hover:bg-muted/50 transition-colors"
    >
      <div className="space-y-1 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="font-medium truncate">{dealer.company_name}</span>
          {dealer.subscription && (
            <>
              <SubscriptionStatusBadge status={dealer.subscription.status} />
              <Badge variant="secondary" className="text-xs">
                {dealer.subscription.plan_name}
              </Badge>
            </>
          )}
          {dealer.onboarding_complete && (
            <Badge variant="outline" className="text-xs text-muted-foreground">
              Onboarding complet
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Mail className="h-3 w-3" />
            {dealer.owner_email || dealer.email}
          </span>
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {format(new Date(dealer.created_at), 'dd MMM yyyy', { locale: ro })}
          </span>
          {dealer.subscription?.current_period_end && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Expiră:{' '}
              {format(new Date(dealer.subscription.current_period_end), 'dd MMM yyyy', {
                locale: ro,
              })}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Users className="h-3 w-3" />
            {dealer.user_count} utilizatori
          </span>
          <span className="flex items-center gap-1">
            <Car className="h-3 w-3" />
            {dealer.car_count} mașini
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 ml-3">
        <Button variant="outline" size="sm" onClick={() => openExtendDialog(dealer)}>
          Extinde
        </Button>
        <Button variant="outline" size="sm" onClick={() => openChangePlanDialog(dealer)}>
          Schimbă plan
        </Button>
        <Button variant="outline" size="sm" onClick={() => openDeactivateDialog(dealer)}>
          Dezactivează
        </Button>
        <Button variant="destructive" size="sm" onClick={() => openDeleteDialog(dealer)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  const renderSkeletons = () => (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between p-3 rounded-md border">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-72" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Administrare Dealeri</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează abonamente, planuri și acces dealeri
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Caută dealer..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button size="sm" onClick={() => setShowInviteDialog(true)}>
            <Mail className="h-4 w-4 mr-1" />
            Invită Dealership
          </Button>
        </div>
      </div>

      <Tabs defaultValue="dealers">
        <TabsList>
          <TabsTrigger value="dealers">Dealerships</TabsTrigger>
          <TabsTrigger value="invites">Invitații</TabsTrigger>
        </TabsList>

        <TabsContent value="dealers" className="space-y-6 mt-4">
          {/* Without subscription */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-amber-500" />
                Fără abonament ({inactiveDealers.length})
              </CardTitle>
              <CardDescription>Dealeri fără abonament activ</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                renderSkeletons()
              ) : inactiveDealers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Toți dealerii au abonament activ
                </p>
              ) : (
                <div className="space-y-3">
                  {inactiveDealers.map((dealer) => renderInactiveRow(dealer))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Dealers */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-green-500" />
                Activi ({activeDealers.length})
              </CardTitle>
              <CardDescription>Dealeri cu abonament activ</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                renderSkeletons()
              ) : activeDealers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Niciun dealer activ
                </p>
              ) : (
                <div className="space-y-3">
                  {activeDealers.map((dealer) => renderActiveRow(dealer))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="invites" className="mt-4">
          <AdminInvitesTab />
        </TabsContent>
      </Tabs>

      {/* Invite Dialog */}
      <InviteDealershipDialog open={showInviteDialog} onOpenChange={setShowInviteDialog} />

      {/* ─── Activate Dialog ────────────────────────────────────────────────── */}
      <Dialog
        open={activateDialog.open}
        onOpenChange={(open) => {
          if (!open) setActivateDialog({ open: false, dealer: null });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activează abonament</DialogTitle>
            <DialogDescription>
              Activează un abonament pentru{' '}
              <span className="font-semibold">{activateDialog.dealer?.company_name}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Plan</Label>
              <Select value={activatePlan} onValueChange={setActivatePlan}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basic">Basic</SelectItem>
                  <SelectItem value="premium">Premium</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activate-days">Durată (zile)</Label>
              <Input
                id="activate-days"
                type="number"
                min={1}
                max={365}
                value={activateDays}
                onChange={(e) => setActivateDays(Number(e.target.value) || 30)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activate-reason">Motiv (opțional)</Label>
              <Textarea
                id="activate-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="De ce activezi manual acest abonament..."
                rows={2}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setActivateDialog({ open: false, dealer: null })}
            >
              Anulează
            </Button>
            <Button onClick={handleActivate} disabled={adminActivate.isPending}>
              {adminActivate.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Activează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Extend Dialog ──────────────────────────────────────────────────── */}
      <Dialog
        open={extendDialog.open}
        onOpenChange={(open) => {
          if (!open) setExtendDialog({ open: false, dealer: null });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extinde abonament</DialogTitle>
            <DialogDescription>
              Extinde abonamentul pentru{' '}
              <span className="font-semibold">{extendDialog.dealer?.company_name}</span>
              {extendDialog.dealer?.subscription?.current_period_end && (
                <>
                  {' '}
                  (expiră{' '}
                  {format(
                    new Date(extendDialog.dealer.subscription.current_period_end),
                    'dd MMM yyyy',
                    { locale: ro }
                  )}
                  )
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="extend-days">Număr de zile</Label>
              <Input
                id="extend-days"
                type="number"
                min={1}
                max={365}
                value={extendDays}
                onChange={(e) => setExtendDays(Number(e.target.value) || 30)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="extend-reason">Motiv (opțional)</Label>
              <Textarea
                id="extend-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="De ce extinzi acest abonament..."
                rows={2}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExtendDialog({ open: false, dealer: null })}
            >
              Anulează
            </Button>
            <Button onClick={handleExtend} disabled={adminExtend.isPending}>
              {adminExtend.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Extinde
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Change Plan Dialog ─────────────────────────────────────────────── */}
      <Dialog
        open={changePlanDialog.open}
        onOpenChange={(open) => {
          if (!open) setChangePlanDialog({ open: false, dealer: null });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schimbă planul</DialogTitle>
            <DialogDescription>
              Schimbă planul pentru{' '}
              <span className="font-semibold">{changePlanDialog.dealer?.company_name}</span>
              {changePlanDialog.dealer?.subscription && (
                <>
                  {' '}
                  (actualmente:{' '}
                  {PLAN_LABELS[changePlanDialog.dealer.subscription.plan_code] ||
                    changePlanDialog.dealer.subscription.plan_name}
                  )
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Plan nou</Label>
              <Select value={newPlanCode} onValueChange={setNewPlanCode}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basic">Basic</SelectItem>
                  <SelectItem value="premium">Premium</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="changeplan-reason">Motiv (opțional)</Label>
              <Textarea
                id="changeplan-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="De ce schimbi planul..."
                rows={2}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setChangePlanDialog({ open: false, dealer: null })}
            >
              Anulează
            </Button>
            <Button onClick={handleChangePlan} disabled={adminChangePlan.isPending}>
              {adminChangePlan.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Schimbă plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Deactivate AlertDialog ─────────────────────────────────────────── */}
      <AlertDialog
        open={deactivateDialog.open}
        onOpenChange={(open) => {
          if (!open) setDeactivateDialog({ open: false, dealer: null });
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dezactivează abonamentul?</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să dezactivezi abonamentul pentru{' '}
              <span className="font-semibold">{deactivateDialog.dealer?.company_name}</span>?
              Utilizatorii vor pierde accesul la platformă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="deactivate-reason">Motiv (opțional)</Label>
            <Textarea
              id="deactivate-reason"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="De ce dezactivezi acest abonament..."
              rows={2}
              maxLength={500}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeactivate();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {adminDeactivate.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Dezactivează
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── Delete Confirmation Dialog ─────────────────────────────────────── */}
      <Dialog
        open={deleteDialog.open}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteDialog({ open: false, dealer: null });
            setConfirmName('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center justify-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Șterge Dealership
            </DialogTitle>
            <DialogDescription>Această acțiune este ireversibilă. Se vor șterge:</DialogDescription>
          </DialogHeader>

          {deleteDialog.dealer && (
            <div className="space-y-4">
              <div className="bg-destructive/10 border border-destructive/20 rounded-md p-4 space-y-2">
                <p className="font-medium text-destructive">{deleteDialog.dealer.company_name}</p>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    {deleteDialog.dealer.user_count} utilizatori (inclusiv din auth)
                  </li>
                  <li className="flex items-center gap-2">
                    <Car className="h-4 w-4" />
                    {deleteDialog.dealer.car_count} mașini și imagini
                  </li>
                  <li className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Toate datele asociate (clienți, contracte, etc.)
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-name">
                  Scrie{' '}
                  <span className="font-mono font-bold">{deleteDialog.dealer.company_name}</span>{' '}
                  pentru a confirma:
                </Label>
                <Input
                  id="confirm-name"
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder="Numele companiei"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="delete-reason">Motiv (opțional)</Label>
                <Textarea
                  id="delete-reason"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="De ce ștergi acest dealership..."
                  rows={2}
                  maxLength={500}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialog({ open: false, dealer: null });
                setConfirmName('');
              }}
            >
              Anulează
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteDealership}
              disabled={
                deleteDealership.isPending ||
                confirmName.trim() !== deleteDialog.dealer?.company_name?.trim()
              }
            >
              {deleteDealership.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Se șterge...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Șterge permanent
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
