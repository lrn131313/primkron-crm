import { ChevronDown, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EQUIPMENT_CATEGORIES, type EquipmentCategory } from '@/constants/carEquipment';

interface CarEquipmentTabProps {
  selectedFeatures: string[];
  customFeatures: string;
  onFeaturesChange: (features: string[]) => void;
  onCustomFeaturesChange: (text: string) => void;
}

const stripDiacritics = (str: string) =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function CarEquipmentTab({
  selectedFeatures,
  customFeatures,
  onFeaturesChange,
  onCustomFeaturesChange,
}: CarEquipmentTabProps) {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [searchTerms, setSearchTerms] = useState<Record<string, string>>({});

  const toggleCategory = (key: string) => {
    setOpenCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isCheckboxChecked = (feature: string) => selectedFeatures.includes(feature);

  const toggleCheckbox = (feature: string) => {
    if (selectedFeatures.includes(feature)) {
      onFeaturesChange(selectedFeatures.filter((f) => f !== feature));
    } else {
      onFeaturesChange([...selectedFeatures, feature]);
    }
  };

  const getSelectValue = (label: string): string => {
    const prefix = `${label}: `;
    const match = selectedFeatures.find((f) => f.startsWith(prefix));
    return match ? match.slice(prefix.length) : '';
  };

  const setSelectValue = (label: string, value: string) => {
    const prefix = `${label}: `;
    const filtered = selectedFeatures.filter((f) => !f.startsWith(prefix));
    if (value) {
      onFeaturesChange([...filtered, `${prefix}${value}`]);
    } else {
      onFeaturesChange(filtered);
    }
  };

  const clearCategory = (category: EquipmentCategory) => {
    const toRemove = new Set<string>();
    category.checkboxes.forEach((cb) => toRemove.add(cb));
    category.selects.forEach((sel) => {
      sel.options.forEach((opt) => toRemove.add(`${sel.label}: ${opt}`));
    });
    onFeaturesChange(selectedFeatures.filter((f) => !toRemove.has(f)));
  };

  const getCategoryCount = (category: EquipmentCategory): number => {
    let count = 0;
    category.checkboxes.forEach((cb) => {
      if (selectedFeatures.includes(cb)) count++;
    });
    category.selects.forEach((sel) => {
      const prefix = `${sel.label}: `;
      if (selectedFeatures.some((f) => f.startsWith(prefix))) count++;
    });
    return count;
  };

  return (
    <div className="space-y-3">
      {EQUIPMENT_CATEGORIES.map((category) => {
        const isOpen = openCategories[category.key] ?? false;
        const count = getCategoryCount(category);

        return (
          <Collapsible
            key={category.key}
            open={isOpen}
            onOpenChange={() => toggleCategory(category.key)}
          >
            <div className="rounded-md border bg-background">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className={`flex w-full items-center justify-between h-8 px-3 text-sm font-medium hover:bg-muted/50 transition-colors ${isOpen ? 'bg-muted/50' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <span>{category.label}</span>
                    {count > 0 && (
                      <span className="inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium h-5 min-w-5 px-1.5">
                        {count}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </CollapsibleTrigger>

              <div
                className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
                style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="border-t p-3 space-y-4">
                    {/* Search bar */}
                    {category.checkboxes.length > 6 && (
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/50" />
                        <Input
                          type="text"
                          placeholder={`Caută în ${category.label.toLowerCase()}...`}
                          className="h-8 text-sm pl-8"
                          value={searchTerms[category.key] || ''}
                          onChange={(e) =>
                            setSearchTerms((prev) => ({ ...prev, [category.key]: e.target.value }))
                          }
                        />
                      </div>
                    )}

                    {/* Dropdowns */}
                    {category.selects.length > 0 && (
                      <div className="grid grid-cols-2 gap-3">
                        {category.selects.map((sel) => {
                          return (
                            <div key={sel.key} className="space-y-1.5">
                              <Label className="text-sm font-medium">{sel.label}</Label>
                              <Select
                                value={getSelectValue(sel.label) || undefined}
                                onValueChange={(value) => setSelectValue(sel.label, value)}
                              >
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue placeholder="Selectează..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {sel.options.map((opt) => (
                                    <SelectItem key={opt} value={opt}>
                                      {opt}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Checkboxes grid */}
                    {category.checkboxes.length > 0 &&
                      (() => {
                        const search = stripDiacritics(searchTerms[category.key] || '');
                        const filtered = search
                          ? category.checkboxes.filter((cb) => stripDiacritics(cb).includes(search))
                          : category.checkboxes;
                        return filtered.length > 0 ? (
                          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                            {filtered.map((checkbox) => (
                              <label
                                key={checkbox}
                                className="flex items-center gap-2 cursor-pointer text-sm py-0.5"
                              >
                                <Checkbox
                                  checked={isCheckboxChecked(checkbox)}
                                  onCheckedChange={() => toggleCheckbox(checkbox)}
                                />
                                <span className="leading-tight">{checkbox}</span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground py-2">
                            Niciun rezultat pentru „{searchTerms[category.key]}"
                          </p>
                        );
                      })()}

                    {/* Clear button */}
                    {count > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="mt-5 text-sm text-muted-foreground h-8"
                        onClick={() => clearCategory(category)}
                      >
                        <X className="h-3 w-3 mr-1" />
                        Deselectează tot ({count})
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Collapsible>
        );
      })}

      {/* Custom features textarea */}
      <div className="space-y-1.5 pt-2">
        <Label className="text-sm font-medium">Alte dotări</Label>
        <Textarea
          value={customFeatures}
          onChange={(e) => onCustomFeaturesChange(e.target.value)}
          placeholder="Dotări suplimentare care nu sunt în listă, separate prin virgulă..."
          rows={2}
        />
        <p className="text-xs text-muted-foreground">
          Separă fiecare dotare cu o virgulă (ex: Dotare custom 1, Dotare custom 2)
        </p>
      </div>
    </div>
  );
}
