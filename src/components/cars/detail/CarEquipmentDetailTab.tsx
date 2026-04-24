import { Check, ChevronsUpDown, ListChecks, Loader2, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { EQUIPMENT_CATEGORIES } from '@/constants/carEquipment';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';

interface CarEquipmentDetailTabProps {
  car: Car;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function CheckedFeature({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="h-4 w-4 rounded-sm border border-primary bg-primary flex items-center justify-center shrink-0">
        <Check className="h-3 w-3 text-primary-foreground" />
      </div>
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function CarEquipmentDetailTab({ car, onUpdateCar }: CarEquipmentDetailTabProps) {
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFeatures, setNewFeatures] = useState('');
  const [saving, setSaving] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const featuresSet = useMemo(() => new Set(car.features || []), [car.features]);
  const customFeatures = useMemo(() => {
    const matched = new Set<string>();
    for (const cat of EQUIPMENT_CATEGORIES) {
      for (const cb of cat.checkboxes) matched.add(cb);
      for (const sel of cat.selects) {
        for (const opt of sel.options) matched.add(`${sel.label}: ${opt}`);
      }
    }
    return (car.features || []).filter((f) => !matched.has(f));
  }, [car.features]);

  const q = norm(equipmentSearch.trim());

  // Category options for the dropdown: {key, label, count}
  const categoryOptions = useMemo(() => {
    const opts: { key: string; label: string; count: number }[] = [
      { key: 'all', label: 'Toate', count: car.features?.length || 0 },
    ];
    for (const cat of EQUIPMENT_CATEGORIES) {
      const count =
        cat.checkboxes.filter((cb) => featuresSet.has(cb)).length +
        cat.selects.filter((s) => s.options.some((o) => featuresSet.has(`${s.label}: ${o}`)))
          .length;
      opts.push({ key: cat.key, label: cat.label, count });
    }
    if (customFeatures.length > 0) {
      opts.push({ key: 'custom', label: 'Alte dotări', count: customFeatures.length });
    }
    return opts;
  }, [car.features, customFeatures.length, featuresSet]);

  const activeCategoryOption =
    categoryOptions.find((o) => o.key === activeCategory) ?? categoryOptions[0];

  const handleAddFeatures = async () => {
    const items = newFeatures
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !featuresSet.has(s));
    if (items.length === 0) return;
    setSaving(true);
    try {
      await onUpdateCar({ id: car.id, features: [...(car.features || []), ...items] });
      setNewFeatures('');
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCloseAdd = () => {
    if (newFeatures.trim()) {
      setShowCloseConfirm(true);
    } else {
      setShowAddForm(false);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary" />
            Dotări
          </h3>
          <Button size="xs" onClick={() => setShowAddForm(true)} disabled={showAddForm}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Adaugă
          </Button>
        </div>

        {/* Add form (Notes-style: gray textarea + helper + actions) */}
        {showAddForm && (
          <div className="space-y-5 mb-4">
            <Textarea
              value={newFeatures}
              onChange={(e) => setNewFeatures(e.target.value)}
              placeholder="Scrie dotările separate prin virgulă (ex: Faruri LED, Trapa panoramică, Scaune încălzite)"
              rows={3}
              className="bg-muted/30"
              autoFocus
              disabled={saving}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (newFeatures.trim()) void handleAddFeatures();
                }
                if (e.key === 'Escape') {
                  handleCloseAdd();
                }
              }}
            />
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Separă dotările prin virgulă pentru a adăuga mai multe deodată.
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" size="xs" onClick={handleCloseAdd} disabled={saving}>
                  Anulează
                </Button>
                <Button
                  size="xs"
                  onClick={handleAddFeatures}
                  disabled={!newFeatures.trim() || saving}
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 mr-1" />
                  )}
                  Adaugă
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Category + Search */}
        <Tabs value={activeCategory} onValueChange={setActiveCategory} className="w-full">
          {/* Category dropdown (Popover, matches Activity filter) */}
          <div className="flex items-center gap-2">
            <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  role="combobox"
                  className={cn(
                    'h-8 text-sm justify-between font-normal min-w-[220px]',
                    activeCategory !== 'all' && 'border-primary/50'
                  )}
                >
                  <span className="truncate">
                    {activeCategoryOption.label} ({activeCategoryOption.count})
                  </span>
                  <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[240px] p-0" align="start">
                <div className="p-1">
                  {categoryOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={cn(
                        'flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm',
                        opt.key === activeCategory && 'bg-muted font-medium'
                      )}
                      onClick={() => {
                        setActiveCategory(opt.key);
                        setCategoryOpen(false);
                      }}
                    >
                      <span className="flex-1 text-left">{opt.label}</span>
                      <span className="text-xs text-muted-foreground">{opt.count}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Search */}
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={equipmentSearch}
              onChange={(e) => setEquipmentSearch(e.target.value)}
              placeholder="Caută dotare..."
              className="pl-9 h-8 text-sm"
            />
            {equipmentSearch && (
              <button
                type="button"
                onClick={() => setEquipmentSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>

          {/* Tab: All */}
          <TabsContent value="all" className="mt-3 space-y-4">
            <AllFeaturesContent
              car={car}
              featuresSet={featuresSet}
              customFeatures={customFeatures}
              q={q}
              searchText={equipmentSearch}
            />
          </TabsContent>

          {/* Tab per category */}
          {EQUIPMENT_CATEGORIES.map((cat) => (
            <CategoryContent
              key={cat.key}
              cat={cat}
              featuresSet={featuresSet}
              q={q}
              searchText={equipmentSearch}
            />
          ))}

          {/* Tab: Custom */}
          {customFeatures.length > 0 && (
            <TabsContent value="custom" className="mt-3">
              <CustomFeaturesContent
                customFeatures={customFeatures}
                q={q}
                searchText={equipmentSearch}
              />
            </TabsContent>
          )}
        </Tabs>
      </div>

      {/* Close confirmation */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Renunți la adăugare?</AlertDialogTitle>
            <AlertDialogDescription>
              Dotările introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                setShowCloseConfirm(false);
                setNewFeatures('');
                setShowAddForm(false);
              }}
            >
              Renunță
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function AllFeaturesContent({
  car,
  featuresSet,
  customFeatures,
  q,
  searchText,
}: {
  car: Car;
  featuresSet: Set<string>;
  customFeatures: string[];
  q: string;
  searchText: string;
}) {
  const allFeatures = car.features || [];
  if (allFeatures.length === 0)
    return (
      <p className="text-sm text-muted-foreground text-center py-4">Nicio dotare înregistrată.</p>
    );

  let hasResults = false;
  const content = (
    <>
      {EQUIPMENT_CATEGORIES.map((cat) => {
        const selectedSelects = cat.selects
          .map((s) => {
            const sel = s.options.find((o) => featuresSet.has(`${s.label}: ${o}`));
            return sel ? `${s.label}: ${sel}` : null;
          })
          .filter(Boolean) as string[];
        const selectedCbs = cat.checkboxes.filter((cb) => featuresSet.has(cb));
        const filteredSelects = q
          ? selectedSelects.filter((f) => norm(f).includes(q))
          : selectedSelects;
        const filteredCbs = q ? selectedCbs.filter((f) => norm(f).includes(q)) : selectedCbs;
        if (filteredSelects.length === 0 && filteredCbs.length === 0) return null;
        hasResults = true;
        return (
          <div key={cat.key}>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              {cat.label}
            </p>
            {filteredSelects.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {filteredSelects.map((item) => (
                  <Badge key={item} variant="secondary" className="text-xs font-normal">
                    {item}
                  </Badge>
                ))}
              </div>
            )}
            <div
              className={`grid gap-x-12 gap-y-1.5 ${filteredCbs.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
            >
              {filteredCbs.map((feature) => (
                <CheckedFeature key={feature} label={feature} />
              ))}
            </div>
          </div>
        );
      })}
      {(() => {
        const filteredCustom = q
          ? customFeatures.filter((f) => norm(f).includes(q))
          : customFeatures;
        if (filteredCustom.length === 0) return null;
        hasResults = true;
        return (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Alte dotări
            </p>
            <div
              className={`grid gap-x-12 gap-y-1.5 ${filteredCustom.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
            >
              {filteredCustom.map((feature) => (
                <CheckedFeature key={feature} label={feature} />
              ))}
            </div>
          </div>
        );
      })()}
    </>
  );

  if (q && !hasResults) {
    const allKnown = EQUIPMENT_CATEGORIES.flatMap((c) => [
      ...c.checkboxes,
      ...c.selects.flatMap((s) => s.options.map((o) => `${s.label}: ${o}`)),
    ]);
    const existsButNotSelected = allKnown.some((f) => norm(f).includes(q));
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        {existsButNotSelected
          ? `\u201E${searchText}\u201D nu este selectată pe această mașină.`
          : `\u201E${searchText}\u201D nu a fost găsită.`}
      </p>
    );
  }
  return content;
}

function CategoryContent({
  cat,
  featuresSet,
  q,
  searchText,
}: {
  cat: (typeof EQUIPMENT_CATEGORIES)[number];
  featuresSet: Set<string>;
  q: string;
  searchText: string;
}) {
  const selectedSelects = cat.selects
    .map((s) => {
      const opt = s.options.find((o) => featuresSet.has(`${s.label}: ${o}`));
      return opt ? `${s.label}: ${opt}` : null;
    })
    .filter(Boolean) as string[];
  const selectedCbs = cat.checkboxes.filter((cb) => featuresSet.has(cb));
  const filteredSelects = q ? selectedSelects.filter((f) => norm(f).includes(q)) : selectedSelects;
  const filteredCbs = q ? selectedCbs.filter((f) => norm(f).includes(q)) : selectedCbs;
  const totalFiltered = filteredSelects.length + filteredCbs.length;

  return (
    <TabsContent key={cat.key} value={cat.key} className="mt-3 space-y-3">
      {totalFiltered === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          {q
            ? cat.checkboxes.some((cb) => norm(cb).includes(q)) ||
              cat.selects.some((s) => s.options.some((o) => norm(`${s.label}: ${o}`).includes(q)))
              ? `\u201E${searchText}\u201D nu este selectată.`
              : `\u201E${searchText}\u201D nu există în ${cat.label}.`
            : 'Nicio dotare selectată în această categorie.'}
        </p>
      ) : (
        <>
          {filteredSelects.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-1">
              {filteredSelects.map((item) => (
                <Badge key={item} variant="secondary" className="text-xs font-normal">
                  {item}
                </Badge>
              ))}
            </div>
          )}
          <div
            className={`grid gap-x-12 gap-y-1.5 ${totalFiltered > 10 ? 'grid-cols-2' : 'grid-cols-1'}`}
          >
            {filteredCbs.map((cb) => (
              <CheckedFeature key={cb} label={cb} />
            ))}
          </div>
        </>
      )}
    </TabsContent>
  );
}

function CustomFeaturesContent({
  customFeatures,
  q,
  searchText,
}: {
  customFeatures: string[];
  q: string;
  searchText: string;
}) {
  const filtered = q ? customFeatures.filter((f) => norm(f).includes(q)) : customFeatures;
  if (filtered.length === 0)
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        {`\u201E${searchText}\u201D nu a fost găsită în dotările suplimentare.`}
      </p>
    );
  return (
    <div
      className={`grid gap-x-12 gap-y-1.5 ${filtered.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
    >
      {filtered.map((feature) => (
        <CheckedFeature key={feature} label={feature} />
      ))}
    </div>
  );
}
