import { Check, ListChecks, Loader2, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EQUIPMENT_CATEGORIES } from '@/constants/carEquipment';
import type { Car } from '@/hooks/useCars';

interface CarEquipmentDetailTabProps {
  car: Car;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function FeatureAdder({
  carId,
  currentFeatures,
  onSave,
}: {
  carId: string;
  currentFeatures: string[];
  onSave: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}) {
  const [newFeature, setNewFeature] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    const trimmed = newFeature.trim();
    if (!trimmed || currentFeatures.includes(trimmed)) return;
    setSaving(true);
    try {
      await onSave({ id: carId, features: [...currentFeatures, trimmed] });
      setNewFeature('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2 mt-3 pt-3 border-t">
      <Input
        value={newFeature}
        onChange={(e) => setNewFeature(e.target.value)}
        placeholder="Adauga dotare..."
        className="flex-1 h-8 text-sm"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleAdd();
          }
        }}
        disabled={saving}
      />
      <Button
        size="sm"
        variant="outline"
        className="h-8"
        onClick={handleAdd}
        disabled={!newFeature.trim() || saving}
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Plus className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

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

  return (
    <div className="flex gap-4 h-full min-h-0">
      {/* Left: equipment list — 70% */}
      <div
        className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden"
        style={{ flex: '7' }}
      >
        <div className="p-4 flex-1 flex flex-col min-h-0">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <ListChecks className="h-4 w-4 text-primary" />
            Dotări
          </h3>
          <Tabs defaultValue="all" className="w-full flex-1 flex flex-col min-h-0">
            <TabsList className="w-full justify-start overflow-x-auto scrollbar-none h-auto flex-wrap gap-1 bg-muted/50 p-1 shrink-0">
              <TabsTrigger value="all" className="text-xs">
                Toate ({car.features?.length || 0})
              </TabsTrigger>
              {EQUIPMENT_CATEGORIES.map((cat) => {
                const count =
                  cat.checkboxes.filter((cb) => featuresSet.has(cb)).length +
                  cat.selects.filter((s) =>
                    s.options.some((o) => featuresSet.has(`${s.label}: ${o}`))
                  ).length;
                return (
                  <TabsTrigger key={cat.key} value={cat.key} className="text-xs">
                    {cat.label}{' '}
                    {count > 0 && <span className="ml-0.5 text-primary">({count})</span>}
                  </TabsTrigger>
                );
              })}
              {customFeatures.length > 0 && (
                <TabsTrigger value="custom" className="text-xs">
                  Alte dotări ({customFeatures.length})
                </TabsTrigger>
              )}
            </TabsList>

            {/* Search input */}
            <div className="relative mt-2 shrink-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={equipmentSearch}
                onChange={(e) => setEquipmentSearch(e.target.value)}
                placeholder="Caută dotare..."
                className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border bg-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                style={{ fontSize: '16px' }}
              />
              {equipmentSearch && (
                <button
                  type="button"
                  onClick={() => setEquipmentSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2"
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                </button>
              )}
            </div>

            {/* Tab: All — only checked features, grouped by category */}
            <TabsContent value="all" className="flex-1 min-h-0 overflow-auto mt-3 pr-1 space-y-4">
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

            {/* Tab: Custom features */}
            {customFeatures.length > 0 && (
              <TabsContent value="custom" className="flex-1 min-h-0 overflow-auto mt-3 pr-1">
                <CustomFeaturesContent
                  customFeatures={customFeatures}
                  q={q}
                  searchText={equipmentSearch}
                />
              </TabsContent>
            )}
          </Tabs>
        </div>
      </div>

      {/* Right: Add custom feature — 30% (desktop only) */}
      <div
        className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent hidden lg:flex flex-col min-h-0 overflow-hidden"
        style={{ flex: '3' }}
      >
        <div className="p-5 pb-3 shrink-0">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            Dotări suplimentare
          </h3>
        </div>
        <div className="px-5 shrink-0">
          <p className="text-xs text-muted-foreground mb-3">
            Adaugă dotări custom care nu se regăsesc în lista standard.
          </p>
          <FeatureAdder carId={car.id} currentFeatures={car.features || []} onSave={onUpdateCar} />
        </div>
        {customFeatures.length > 0 && (
          <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4">
            <div className="mt-4 pt-3 border-t space-y-1">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                Adăugate ({customFeatures.length})
              </p>
              {customFeatures.map((f) => (
                <div key={f} className="flex items-center gap-2 text-sm">
                  <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="truncate">{f}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile: Add custom feature — below card */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent lg:hidden mt-4 absolute bottom-0 left-0 right-0">
        <div className="p-4">
          <p className="text-xs text-muted-foreground mb-1.5">Dotări suplimentare</p>
          <FeatureAdder carId={car.id} currentFeatures={car.features || []} onSave={onUpdateCar} />
        </div>
      </div>
    </div>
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
      <p className="text-sm text-muted-foreground text-center py-4">Nicio dotare inregistrata.</p>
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
    <TabsContent
      key={cat.key}
      value={cat.key}
      className="flex-1 min-h-0 overflow-auto mt-3 pr-1 space-y-3"
    >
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
