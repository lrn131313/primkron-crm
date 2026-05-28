import { Building2, Loader2, MoreVertical, Plus, Puzzle, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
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
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminDealerships,
  useCreateFeature,
  useDealershipFeatures,
  useDeleteFeature,
  useFeatureDefinitions,
  useToggleFeature,
  useToggleFeatureForAll,
} from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

interface FeatureDef {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_premium: boolean;
}

interface DealerRow {
  id: string;
  company_name: string;
  email?: string | null;
}

/**
 * Admin features matrix. Rows = dealers, columns = features, cells =
 * per-dealer toggle. Each column header has bulk toggles ("Toți / Nimeni")
 * that flip the feature for every dealer in the current filtered view.
 * Each feature column has a `…` menu with the Delete affordance.
 */
export default function AdminFeatures() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  const { data: features = [], isLoading: featuresLoading } = useFeatureDefinitions();
  const { data: dealerships = [], isLoading: dealershipsLoading } = useAdminDealerships();
  const { data: dealershipFeatures = [], isLoading: dfLoading } = useDealershipFeatures();

  const createFeature = useCreateFeature();
  const toggleFeature = useToggleFeature();
  const toggleFeatureForAll = useToggleFeatureForAll();
  const deleteFeature = useDeleteFeature();

  const [search, setSearch] = useState('');
  const [showNewFeature, setShowNewFeature] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<FeatureDef | null>(null);
  const [newFeature, setNewFeature] = useState({
    code: '',
    name: '',
    description: '',
    is_premium: true,
  });

  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') navigate('/', { replace: true });
  }, [role, authLoading, navigate]);

  // Index for O(1) cell lookups.
  const enabledMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const df of dealershipFeatures) {
      m.set(`${df.dealership_id}::${df.feature_code}`, !!df.enabled);
    }
    return m;
  }, [dealershipFeatures]);

  const filteredDealers = useMemo<DealerRow[]>(() => {
    const q = search.trim().toLowerCase();
    const list = dealerships as DealerRow[];
    if (!q) return list;
    return list.filter(
      (d) =>
        d.company_name?.toLowerCase().includes(q) || d.email?.toLowerCase().includes(q) || false
    );
  }, [dealerships, search]);

  const isLoading = featuresLoading || dealershipsLoading || dfLoading;

  if (authLoading || role !== 'saas_admin') return null;

  const handleCreateFeature = async () => {
    if (!newFeature.code || !newFeature.name) return;
    await createFeature.mutateAsync({
      code: newFeature.code,
      name: newFeature.name,
      description: newFeature.description || null,
      is_premium: newFeature.is_premium,
    });
    setShowNewFeature(false);
    setNewFeature({ code: '', name: '', description: '', is_premium: true });
  };

  const featureUsageCount = (code: string) =>
    dealershipFeatures.filter((df) => df.feature_code === code && df.enabled).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Funcționalități"
        description="Activează / dezactivează module per dealership. Bifează doar ce a contractat."
        action={
          <Button onClick={() => setShowNewFeature(true)}>
            <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
            Feature nou
          </Button>
        }
      />

      {/* Search bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută dealer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {filteredDealers.length} dealeri · {features.length} feature-uri
        </span>
      </div>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : features.length === 0 ? (
        <AdminStateBlock
          variant="empty"
          icon={<Puzzle className="h-10 w-10" aria-hidden="true" />}
          title="Niciun feature definit"
          description="Creează primul feature ca să-l poți activa per dealership."
        />
      ) : filteredDealers.length === 0 ? (
        <AdminStateBlock
          variant="empty"
          icon={<Building2 className="h-10 w-10" aria-hidden="true" />}
          title="Niciun dealer pentru filtrul curent"
          description={search ? `Niciun rezultat pentru „${search}".` : 'Niciun dealer în sistem.'}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-muted/40 backdrop-blur">
                  <tr>
                    <th className="sticky left-0 z-20 min-w-[220px] border-b border-r bg-muted/40 px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      Dealer
                    </th>
                    {features.map((f) => {
                      const used = featureUsageCount(f.code);
                      return (
                        <th
                          key={f.id}
                          className="min-w-[160px] border-b px-3 py-2 text-left align-top"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-semibold">{f.name}</span>
                                {f.is_premium && (
                                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                                    Premium
                                  </Badge>
                                )}
                              </div>
                              <code className="block truncate text-[10px] text-muted-foreground">
                                {f.code}
                              </code>
                              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                                Activ la {used}/{dealerships.length}
                              </span>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 shrink-0"
                                  aria-label={`Acțiuni pentru ${f.name}`}
                                >
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() =>
                                    toggleFeatureForAll.mutate({
                                      featureCode: f.code,
                                      enable: true,
                                      dealershipIds: filteredDealers.map((d) => d.id),
                                    })
                                  }
                                >
                                  Activează la toți
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    toggleFeatureForAll.mutate({
                                      featureCode: f.code,
                                      enable: false,
                                      dealershipIds: filteredDealers.map((d) => d.id),
                                    })
                                  }
                                >
                                  Dezactivează la toți
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setPendingDelete(f)}
                                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Șterge feature
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {filteredDealers.map((d, idx) => (
                    <tr
                      key={d.id}
                      className={idx % 2 === 0 ? 'bg-background' : 'bg-muted/20 hover:bg-muted/30'}
                    >
                      <td className="sticky left-0 z-10 min-w-[220px] border-r border-b bg-inherit px-4 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{d.company_name}</p>
                          {d.email && (
                            <p className="truncate text-xs text-muted-foreground">{d.email}</p>
                          )}
                        </div>
                      </td>
                      {features.map((f) => {
                        const enabled = enabledMap.get(`${d.id}::${f.code}`) ?? false;
                        return (
                          <td key={f.id} className="border-b px-3 py-2 align-middle">
                            <Switch
                              checked={enabled}
                              aria-label={`${f.name} pentru ${d.company_name}`}
                              onCheckedChange={() =>
                                toggleFeature.mutate({
                                  dealershipId: d.id,
                                  featureCode: f.code,
                                  enabled,
                                })
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* New Feature Dialog (unchanged from previous AdminFeatures impl) */}
      <Dialog open={showNewFeature} onOpenChange={setShowNewFeature}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adaugă Feature Nou</DialogTitle>
            <DialogDescription>
              Creează o nouă definiție de feature care poate fi activată per dealership.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="code">Cod unic *</Label>
              <Input
                id="code"
                placeholder="advanced_reports"
                value={newFeature.code}
                onChange={(e) => setNewFeature({ ...newFeature, code: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Folosit în cod: useFeature('{newFeature.code || 'cod'}')
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Nume afișat *</Label>
              <Input
                id="name"
                placeholder="Rapoarte Avansate"
                value={newFeature.name}
                onChange={(e) => setNewFeature({ ...newFeature, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Descriere</Label>
              <Textarea
                id="description"
                placeholder="Ce face acest feature…"
                value={newFeature.description}
                onChange={(e) => setNewFeature({ ...newFeature, description: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="is_premium"
                checked={newFeature.is_premium}
                onCheckedChange={(checked) => setNewFeature({ ...newFeature, is_premium: checked })}
              />
              <Label htmlFor="is_premium">Feature Premium</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewFeature(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleCreateFeature}
              disabled={createFeature.isPending || !newFeature.code || !newFeature.name}
            >
              {createFeature.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Creează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete feature confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Acest feature va fi eliminat permanent + activările lui per dealer.
              {pendingDelete && featureUsageCount(pendingDelete.code) > 0 && (
                <span className="mt-2 block text-amber-600 dark:text-amber-400">
                  Activ la {featureUsageCount(pendingDelete.code)} dealeri. Vor pierde acces.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => {
                if (!pendingDelete) return;
                deleteFeature.mutate({
                  featureId: pendingDelete.id,
                  featureCode: pendingDelete.code,
                });
                setPendingDelete(null);
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
