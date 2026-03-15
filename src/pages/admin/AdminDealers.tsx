import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Car,
  CheckCircle,
  Loader2,
  Mail,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  type DealerWithAccess,
  useAdminDealers,
  useDeleteDealership,
  useToggleAccess,
} from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

export default function AdminDealers() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { data: dealers = [], isLoading } = useAdminDealers();
  const toggleAccess = useToggleAccess();
  const deleteDealership = useDeleteDealership();

  const [search, setSearch] = useState('');
  const [revokeDialog, setRevokeDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({
    open: false,
    dealer: null,
  });
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({
    open: false,
    dealer: null,
  });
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

  const pendingDealers = useMemo(
    () => filteredDealers.filter((d) => !d.onboarding_progress?.step_payment_method),
    [filteredDealers]
  );
  const activeDealers = useMemo(
    () => filteredDealers.filter((d) => d.onboarding_progress?.step_payment_method),
    [filteredDealers]
  );

  const handleToggleAccess = (dealer: DealerWithAccess, currentAccess: boolean) => {
    if (currentAccess) {
      // Show revoke confirmation dialog
      setRevokeDialog({ open: true, dealer });
    } else {
      // Grant access directly
      toggleAccess.mutate({ dealershipId: dealer.id, currentAccess: false });
    }
  };

  const confirmRevokeAccess = () => {
    if (!revokeDialog.dealer) return;
    toggleAccess.mutate(
      { dealershipId: revokeDialog.dealer.id, currentAccess: true },
      { onSettled: () => setRevokeDialog({ open: false, dealer: null }) }
    );
  };

  const openDeleteDialog = (dealer: DealerWithAccess) => {
    setDeleteDialog({ open: true, dealer });
    setConfirmName('');
  };

  const handleDeleteDealership = async () => {
    if (!deleteDialog.dealer || confirmName.trim() !== deleteDialog.dealer.company_name.trim()) {
      return;
    }
    await deleteDealership.mutateAsync({
      dealershipId: deleteDialog.dealer.id,
      companyName: deleteDialog.dealer.company_name,
    });
    setDeleteDialog({ open: false, dealer: null });
    setConfirmName('');
  };

  if (role !== 'saas_admin' && !authLoading) {
    return null;
  }

  const renderDealerRow = (dealer: DealerWithAccess, isActive: boolean) => (
    <div
      key={dealer.id}
      className={`flex items-center justify-between p-3 rounded-md border hover:bg-muted/50 transition-colors ${
        !isActive ? 'bg-amber-100 border-amber-200 dark:bg-amber-950 dark:border-amber-800' : ''
      }`}
    >
      <div className="space-y-1 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="font-medium truncate">{dealer.company_name}</span>
          {isActive && dealer.onboarding_progress?.is_complete && (
            <Badge variant="secondary" className="text-xs">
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
        {isActive ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Acces</span>
            <Switch
              checked={!!dealer.onboarding_progress?.step_payment_method}
              onCheckedChange={() => handleToggleAccess(dealer, true)}
              disabled={
                toggleAccess.isPending && toggleAccess.variables?.dealershipId === dealer.id
              }
              aria-label={`Comută accesul pentru ${dealer.company_name}`}
            />
          </div>
        ) : (
          <Button
            onClick={() => handleToggleAccess(dealer, false)}
            disabled={toggleAccess.isPending && toggleAccess.variables?.dealershipId === dealer.id}
            size="sm"
          >
            {toggleAccess.isPending && toggleAccess.variables?.dealershipId === dealer.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              'Acordă acces'
            )}
          </Button>
        )}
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
          <h1 className="text-xl sm:text-2xl font-bold">Administrare Dealeri</h1>
          <p className="text-sm text-muted-foreground">
            Acordă acces, gestionează sau șterge dealeri
          </p>
        </div>
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută dealer..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Pending Access */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-amber-500" />
            În așteptare ({pendingDealers.length})
          </CardTitle>
          <CardDescription>Dealeri care așteaptă acces la platformă</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            renderSkeletons()
          ) : pendingDealers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Niciun dealer în așteptare
            </p>
          ) : (
            <div className="space-y-3">
              {pendingDealers.map((dealer) => renderDealerRow(dealer, false))}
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
          <CardDescription>Dealeri cu acces la platformă</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            renderSkeletons()
          ) : activeDealers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Niciun dealer activ</p>
          ) : (
            <div className="space-y-3">
              {activeDealers.map((dealer) => renderDealerRow(dealer, true))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Revoke Access AlertDialog */}
      <AlertDialog
        open={revokeDialog.open}
        onOpenChange={(open) => {
          if (!open) setRevokeDialog({ open: false, dealer: null });
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revocă accesul?</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să revoci accesul pentru{' '}
              <span className="font-semibold">{revokeDialog.dealer?.company_name}</span>?
              Utilizatorii vor fi deconectați imediat.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmRevokeAccess();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {toggleAccess.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Revocă acces
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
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
            <DialogTitle className="flex items-center gap-2 text-destructive">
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
