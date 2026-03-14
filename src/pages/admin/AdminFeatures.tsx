import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import {
  useFeatureDefinitions,
  useAdminDealerships,
  useDealershipFeatures,
  useCreateFeature,
  useToggleFeature,
  useToggleFeatureForAll,
  useDeleteFeature,
  type FeatureDefinition,
  type DealershipBasic,
  type DealershipFeature,
} from '@/hooks/useAdminData';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Loader2, Plus, Puzzle, Building2, Settings2, Trash2, Check, X } from 'lucide-react';

export default function AdminFeatures() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  // Data hooks
  const { data: features = [], isLoading: featuresLoading } = useFeatureDefinitions();
  const { data: dealerships = [], isLoading: dealershipsLoading } = useAdminDealerships();
  const { data: dealershipFeatures = [], isLoading: dfLoading } = useDealershipFeatures();

  // Mutations
  const createFeature = useCreateFeature();
  const toggleFeature = useToggleFeature();
  const toggleFeatureForAll = useToggleFeatureForAll();
  const deleteFeature = useDeleteFeature();

  // Local state
  const [selectedDealership, setSelectedDealership] = useState<string | null>(null);
  const [showNewFeature, setShowNewFeature] = useState(false);
  const [newFeature, setNewFeature] = useState({ code: '', name: '', description: '', is_premium: true });

  const isLoading = featuresLoading || dealershipsLoading || dfLoading;

  // Guard: Only saas_admin can access
  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  if (authLoading) {
    return null;
  }

  if (role !== 'saas_admin') {
    return null;
  }

  const handleCreateFeature = async () => {
    if (!newFeature.code || !newFeature.name) {
      return;
    }
    await createFeature.mutateAsync({
      code: newFeature.code,
      name: newFeature.name,
      description: newFeature.description || null,
      is_premium: newFeature.is_premium,
    });
    setShowNewFeature(false);
    setNewFeature({ code: '', name: '', description: '', is_premium: true });
  };

  const isFeatureEnabled = (dealershipId: string, featureCode: string): boolean => {
    const feature = dealershipFeatures.find(
      (df) => df.dealership_id === dealershipId && df.feature_code === featureCode
    );
    return feature?.enabled ?? false;
  };

  const getFeatureUsageCount = (featureCode: string): number => {
    return dealershipFeatures.filter((df) => df.feature_code === featureCode && df.enabled).length;
  };

  const selectedDealershipData = dealerships.find((d) => d.id === selectedDealership);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Feature Flags</h1>
          <p className="text-sm text-muted-foreground">Gestionează features custom per dealership</p>
        </div>
        <Button onClick={() => setShowNewFeature(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Feature nou
        </Button>
      </div>

      {/* New Feature Dialog */}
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
                placeholder="Ce face acest feature..."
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
            <Button onClick={handleCreateFeature} disabled={createFeature.isPending || !newFeature.code || !newFeature.name}>
              {createFeature.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Creează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Loading skeletons */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-36 mt-1" />
            </CardHeader>
            <CardContent className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-md" />
              ))}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-4 w-64 mt-1" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-32 w-full rounded-md" />
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Features List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Puzzle className="h-5 w-5" />
                Features Disponibile ({features.length})
              </CardTitle>
              <CardDescription>Toate feature-urile definite</CardDescription>
            </CardHeader>
            <CardContent>
              {features.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Niciun feature definit. Creează primul!
                </p>
              ) : (
                <div className="space-y-2">
                  {features.map((feature) => {
                    const usageCount = getFeatureUsageCount(feature.code);
                    return (
                      <div key={feature.id} className="rounded-md border p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{feature.name}</span>
                          <div className="flex items-center gap-2">
                            {feature.is_premium && (
                              <Badge variant="secondary">Premium</Badge>
                            )}
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Șterge Feature</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Ești sigur că vrei să ștergi &quot;{feature.name}&quot;?
                                    {usageCount > 0 && (
                                      <span className="block mt-2 text-amber-600 dark:text-amber-400">
                                        Acest feature este activ la {usageCount} dealeri.
                                      </span>
                                    )}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Anulează</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="bg-destructive hover:bg-destructive/90"
                                    onClick={() =>
                                      deleteFeature.mutate({
                                        featureId: feature.id,
                                        featureCode: feature.code,
                                      })
                                    }
                                  >
                                    Șterge
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                        <code className="text-xs text-muted-foreground block">{feature.code}</code>
                        {feature.description && (
                          <p className="text-xs text-muted-foreground">{feature.description}</p>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t">
                          <span className="text-xs text-muted-foreground">
                            Activ la {usageCount}/{dealerships.length} dealeri
                          </span>
                          <div className="flex gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-6 text-xs"
                              onClick={() =>
                                toggleFeatureForAll.mutate({
                                  featureCode: feature.code,
                                  enable: true,
                                  dealershipIds: dealerships.map((d) => d.id),
                                })
                              }
                            >
                              <Check className="h-3 w-3 mr-1" />
                              Toți
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-6 text-xs"
                              onClick={() =>
                                toggleFeatureForAll.mutate({
                                  featureCode: feature.code,
                                  enable: false,
                                  dealershipIds: dealerships.map((d) => d.id),
                                })
                              }
                            >
                              <X className="h-3 w-3 mr-1" />
                              Nimeni
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Dealership Selector & Feature Assignment */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings2 className="h-5 w-5" />
                Configurare per Dealership
              </CardTitle>
              <CardDescription>Selectează un dealership pentru a gestiona features</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={selectedDealership || ''} onValueChange={setSelectedDealership}>
                <SelectTrigger>
                  <SelectValue placeholder="Selectează dealership..." />
                </SelectTrigger>
                <SelectContent>
                  {dealerships.map((dealer) => (
                    <SelectItem key={dealer.id} value={dealer.id}>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        {dealer.company_name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedDealership && selectedDealershipData && (
                <div className="space-y-4">
                  <div className="p-3 bg-muted/30 rounded-md border">
                    <p className="font-medium">{selectedDealershipData.company_name}</p>
                    <p className="text-sm text-muted-foreground">{selectedDealershipData.email}</p>
                  </div>

                  {features.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Creează features pentru a le putea activa.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {features.map((feature) => {
                        const enabled = isFeatureEnabled(selectedDealership, feature.code);
                        return (
                          <div
                            key={feature.id}
                            className={`rounded-md border p-3 flex items-center justify-between transition-colors ${
                              enabled
                                ? 'bg-green-100 border-green-200 dark:bg-green-950 dark:border-green-800'
                                : ''
                            }`}
                          >
                            <div>
                              <span className="font-medium">{feature.name}</span>
                              <p className="text-xs text-muted-foreground">{feature.code}</p>
                            </div>
                            <Switch
                              checked={enabled}
                              aria-label={`Toggle ${feature.name}`}
                              onCheckedChange={() =>
                                toggleFeature.mutate({
                                  dealershipId: selectedDealership,
                                  featureCode: feature.code,
                                  enabled,
                                })
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {!selectedDealership && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Selectează un dealership pentru a vedea și gestiona features.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
