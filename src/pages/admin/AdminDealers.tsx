import { AlertTriangle, Car, Loader2, Mail, Plus, Trash2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminDealersKpiCards } from '@/components/admin/AdminDealersKpiCards';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { DealerTable } from '@/components/admin/DealerTable';
import { filterDealers, pageSlice, sortDealers } from '@/components/admin/dealerListFilter';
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
import { Button } from '@/components/ui/button';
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
import { MultiSelectPopover } from '@/components/ui/multi-select-popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  type AdminDealerRow,
  type DealerFilters,
  type DealerWithAccess,
  useAdminActivate,
  useAdminDeactivate,
  useAdminDealers,
  useAllAdminDealers,
  useDeleteDealership,
} from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';
import { AdminInvitesTab } from './AdminInvitesTab';
import { InviteDealershipDialog } from './InviteDealershipDialog';

const PAGE_SIZE = 20;

const PLAN_OPTIONS = [
  { value: 'basic', label: 'Silver' },
  { value: 'premium', label: 'Gold' },
  { value: 'enterprise', label: 'Platinum' },
];
const STATUS_OPTIONS = [
  { value: 'active', label: 'Activ' },
  { value: 'trial', label: 'Trial' },
  { value: 'pending', label: 'În așteptare' },
];
const EMAIL_OPTIONS = [
  { value: 'valid', label: 'Valid' },
  { value: 'bounced', label: 'Respins' },
];

/** Parse a comma-separated URL param into a string[] (for dashboard deep-links). */
const splitParam = (sp: URLSearchParams, key: string): string[] | undefined => {
  const v = sp.get(key);
  return v ? v.split(',').filter(Boolean) : undefined;
};

/** Trigger label: all-label when empty, the single option's label, else "N <noun>". */
const filterLabel = (
  sel: string[] | undefined,
  opts: { value: string; label: string }[],
  allLabel: string,
  plural: string
): string => {
  if (!sel?.length) return allLabel;
  if (sel.length === 1) return opts.find((o) => o.value === sel[0])?.label ?? allLabel;
  return `${sel.length} ${plural}`;
};

export default function AdminDealers() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Pull initial filters from URL once (so dashboard alert-card links work).
  // Lazy initializer reads searchParams at mount; later URL changes do not
  // overwrite local filter state — that's an explicit Slice 6 decision.
  const [filters, setFilters] = useState<DealerFilters>(() => ({
    q: searchParams.get('q') ?? undefined,
    plan: splitParam(searchParams, 'plan'),
    status: splitParam(searchParams, 'status'),
    email_status: splitParam(searchParams, 'email_status'),
  }));
  const [page, setPage] = useState(0);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') ?? 'dealers');

  // Per-filter popover open state.
  const [planOpen, setPlanOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  // Open invite dialog when ?action=invite present
  const [showInviteDialog, setShowInviteDialog] = useState(searchParams.get('action') === 'invite');

  const { data: allDealers = [], isLoading, isError, refetch } = useAllAdminDealers();

  // Full list → filter + sort + paginate client-side (admin scale). `total` is
  // the filtered length, so the footer + pagination are correct on every page.
  const filtered = useMemo(() => filterDealers(allDealers, filters), [allDealers, filters]);
  const sorted = useMemo(
    () => sortDealers(filtered, filters.sortBy ?? 'created_at', filters.sortDir ?? 'desc'),
    [filtered, filters.sortBy, filters.sortDir]
  );
  const total = sorted.length;
  const rows = useMemo(() => pageSlice(sorted, page, PAGE_SIZE), [sorted, page]);

  // Legacy DealerWithAccess[] feed — needed so dialogs receive the rich
  // `subscription`/`owner_id`/`car_count` shape that the existing mutation
  // payloads consume. Cheaper than re-fetching per-row, and shares cache
  // with other admin views (useAdminDealers already used elsewhere).
  const { data: legacyDealers = [] } = useAdminDealers();
  const legacyById = useMemo(() => {
    const m = new Map<string, DealerWithAccess>();
    for (const d of legacyDealers) m.set(d.id, d);
    return m;
  }, [legacyDealers]);

  const adminActivate = useAdminActivate();
  const adminDeactivate = useAdminDeactivate();
  const deleteDealership = useDeleteDealership();

  // Override reason (shared across all dialogs)
  const [overrideReason, setOverrideReason] = useState('');

  // Activate dialog state
  const [activateDialog, setActivateDialog] = useState<{
    open: boolean;
    dealer: DealerWithAccess | null;
  }>({ open: false, dealer: null });
  const [activatePlan, setActivatePlan] = useState('basic');
  const [activateDays, setActivateDays] = useState(30);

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

  // Guard: only saas_admin
  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  // Helper: update filters AND reset to page 0 (page reset must accompany
  // every filter change; an effect-driven reset trips biome's
  // useExhaustiveDependencies since the effect body reads no filter field).
  const updateFilters = (patch: Partial<DealerFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };

  // Toggle one value within a multi-select filter (match-ANY); empty → undefined.
  const toggleFilter = (key: 'plan' | 'status' | 'email_status', value: string) => {
    const cur = filters[key] ?? [];
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
    updateFilters({ [key]: next.length ? next : undefined });
  };

  const hasActiveFilters = !!(
    filters.q ||
    filters.plan?.length ||
    filters.status?.length ||
    filters.email_status?.length
  );

  const resetAllFilters = () =>
    updateFilters({ q: undefined, plan: undefined, status: undefined, email_status: undefined });

  // Strip ?action=invite from URL once consumed (avoid reopening on refresh)
  useEffect(() => {
    if (searchParams.get('action') === 'invite') {
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  if (role !== 'saas_admin' && !authLoading) {
    return null;
  }

  const sortChange = (col: keyof AdminDealerRow) => {
    setFilters((f) => ({
      ...f,
      sortBy: col,
      sortDir: f.sortBy === col && f.sortDir === 'desc' ? 'asc' : 'desc',
    }));
  };

  // Resolve row → legacy dealer (with subscription, owner_id, counts) for
  // dialog handlers. Falls back to a synthetic shape if not yet loaded.
  const toLegacy = (row: AdminDealerRow): DealerWithAccess => {
    const existing = legacyById.get(row.id);
    if (existing) return existing;
    return {
      id: row.id,
      company_name: row.company_name,
      email: row.email,
      created_at: row.created_at,
      is_active: row.is_active,
      subscription: null,
      onboarding_complete: false,
      owner_id: null,
      owner_email: null,
      user_count: 0,
      car_count: 0,
    };
  };

  const handleRowToggleActive = (row: AdminDealerRow) => {
    const dealer = toLegacy(row);
    if (row.is_active) {
      setDeactivateDialog({ open: true, dealer });
      setOverrideReason('');
    } else {
      setActivateDialog({ open: true, dealer });
      setActivatePlan(legacyById.get(row.id)?.subscription?.plan_code || 'basic');
      setActivateDays(30);
      setOverrideReason('');
    }
  };

  const handleRowDelete = (row: AdminDealerRow) => {
    setDeleteDialog({ open: true, dealer: toLegacy(row) });
    setConfirmName('');
    setOverrideReason('');
  };

  // ─── Mutation handlers (preserved from previous AdminDealers) ───────────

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

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasRows = !isLoading && rows.length > 0;
  const hasNoRows = !isLoading && total === 0;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Dealeri"
        description="Listă completă · activează, suspendă, șterge."
        action={
          <Button size="sm" onClick={() => setShowInviteDialog(true)}>
            <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Invită dealer
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="dealers">Dealerships</TabsTrigger>
          <TabsTrigger value="invites">Invitații</TabsTrigger>
        </TabsList>

        <TabsContent value="dealers" className="space-y-4 mt-4">
          <AdminDealersKpiCards dealers={legacyDealers} />
          <div className="flex flex-wrap gap-2 items-center">
            <Input
              placeholder="Caută după nume / CUI / email..."
              className="h-8 w-72"
              value={filters.q ?? ''}
              onChange={(e) => updateFilters({ q: e.target.value || undefined })}
            />
            <MultiSelectPopover
              open={planOpen}
              onOpenChange={setPlanOpen}
              label={filterLabel(filters.plan, PLAN_OPTIONS, 'Toate planurile', 'planuri')}
              items={PLAN_OPTIONS}
              selected={filters.plan ?? []}
              onToggle={(v) => toggleFilter('plan', v)}
              onReset={() => updateFilters({ plan: undefined })}
              width="sm:w-40"
            />
            <MultiSelectPopover
              open={statusOpen}
              onOpenChange={setStatusOpen}
              label={filterLabel(filters.status, STATUS_OPTIONS, 'Toate statusurile', 'statusuri')}
              items={STATUS_OPTIONS}
              selected={filters.status ?? []}
              onToggle={(v) => toggleFilter('status', v)}
              onReset={() => updateFilters({ status: undefined })}
              width="sm:w-40"
            />
            <Select
              value={filters.email_status?.[0] ?? 'all'}
              onValueChange={(v) => updateFilters({ email_status: v === 'all' ? undefined : [v] })}
            >
              <SelectTrigger className="h-8 w-40 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toate emailurile</SelectItem>
                {EMAIL_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" className="h-8 text-sm" onClick={resetAllFilters}>
                <X className="h-3 w-3 mr-1" aria-hidden="true" />
                Resetează
              </Button>
            )}
          </div>

          {isError ? (
            <AdminStateBlock
              variant="error"
              message="Nu s-au putut încărca dealerii."
              onRetry={() => refetch()}
            />
          ) : hasNoRows ? (
            hasActiveFilters ? (
              <AdminStateBlock
                variant="empty"
                title="Niciun dealer pentru aceste filtre"
                description="Niciun dealer nu corespunde căutării sau filtrelor selectate."
                action={
                  <Button size="sm" variant="outline" onClick={resetAllFilters}>
                    Resetează filtrele
                  </Button>
                }
              />
            ) : (
              <AdminStateBlock
                variant="empty"
                title="Niciun dealer încă"
                description="Trimite o invitație pentru a începe."
                action={
                  <Button size="sm" onClick={() => setShowInviteDialog(true)}>
                    Invită primul dealer
                  </Button>
                }
              />
            )
          ) : (
            <>
              <DealerTable
                rows={rows}
                loading={isLoading}
                sortBy={filters.sortBy ?? 'created_at'}
                sortDir={filters.sortDir ?? 'desc'}
                onSortChange={sortChange}
                onDelete={handleRowDelete}
                onToggleActive={handleRowToggleActive}
              />

              {hasRows && total > PAGE_SIZE && (
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-2">
                  <span>
                    {total} dealeri total · pagina {page + 1} din {totalPages}
                  </span>
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page === 0}
                      onClick={() => setPage(page - 1)}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={(page + 1) * PAGE_SIZE >= total}
                      onClick={() => setPage(page + 1)}
                    >
                      Următor
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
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
              {adminActivate.isPending && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />
              )}
              Activează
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
              {adminDeactivate.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />
              ) : null}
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
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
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
                    <Users className="h-4 w-4" aria-hidden="true" />
                    {deleteDialog.dealer.user_count} utilizatori (inclusiv din auth)
                  </li>
                  <li className="flex items-center gap-2">
                    <Car className="h-4 w-4" aria-hidden="true" />
                    {deleteDialog.dealer.car_count} mașini și imagini
                  </li>
                  <li className="flex items-center gap-2">
                    <Mail className="h-4 w-4" aria-hidden="true" />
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
                  <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />
                  Se șterge...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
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
