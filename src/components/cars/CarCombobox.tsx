import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ControllerRenderProps } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { FormControl, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useCarById, useCarSearch } from '@/hooks/useCars';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { ComboboxRowNotes } from '@/lib/comboboxRowNotes';
import { cn } from '@/lib/utils';

type CarLike = {
  id: string;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  vin?: string | null;
  stock_number?: string | null;
};

function getCarLabel(car: CarLike): string {
  const main = `${car.make || ''} ${car.model || ''}`.trim();
  if (!main) return '—';
  return car.year ? `${main} (${car.year})` : main;
}

interface CarComboboxProps {
  field: ControllerRenderProps<any, any>;
  disabled?: boolean;
  /** Form label text. Default: "Mașină" */
  label?: string;
  /** Trigger button placeholder when nothing is selected. Default: "Selectează mașina" */
  placeholder?: string;
  /** Show an X clear button when a value is selected. Default: false */
  clearable?: boolean;
  /** Status filter applied server-side. Default: ['available'] */
  statuses?: string[];
  /**
   * Optional per-row notes keyed by car id. `blocked` rows render disabled with
   * the reason, so a dead-end pick is visible up front. Absent → the list
   * behaves exactly as before (this component has 6 consumers).
   */
  rowNotes?: ComboboxRowNotes;
}

export function CarCombobox({
  field,
  disabled = false,
  label = 'Mașină',
  placeholder = 'Selectează mașina',
  clearable = false,
  statuses = ['available'],
  rowNotes,
}: CarComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  // Fetch top 30 matching cars server-side (only when popover is open)
  const { data: searchResults = [], isLoading } = useCarSearch(debouncedSearch, {
    enabled: open,
    statuses,
  });

  // Resolve the currently-selected car's label even if it isn't in the current
  // search page (or has a status not in `statuses`, e.g. a fixed/already-linked car)
  const { car: carById } = useCarById(field.value || undefined);
  const selectedFromResults = searchResults.find((c) => c.id === field.value);
  const selectedCar: CarLike | undefined =
    selectedFromResults ?? (field.value ? (carById ?? undefined) : undefined);

  // Ensure the selected car is always visible in the list so the check mark renders
  const displayedCars = useMemo<CarLike[]>(() => {
    if (!selectedCar) return searchResults;
    const alreadyPresent = searchResults.some((c) => c.id === selectedCar.id);
    return alreadyPresent ? searchResults : [selectedCar, ...searchResults];
  }, [searchResults, selectedCar]);

  const showClear = clearable && !disabled && !!field.value;

  return (
    <FormItem className="flex flex-col">
      <FormLabel className="text-sm">{label}</FormLabel>
      <Popover open={disabled ? false : open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FormControl>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              disabled={disabled}
              aria-expanded={open}
              className={cn(
                'w-full justify-between font-normal overflow-hidden h-8 text-sm',
                !field.value && 'text-muted-foreground'
              )}
            >
              <span className="truncate">
                {selectedCar ? getCarLabel(selectedCar) : placeholder}
              </span>
              {showClear ? (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Șterge selecția"
                  className="ml-2 shrink-0 opacity-50 hover:opacity-100 cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    field.onChange(null);
                    setOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      e.preventDefault();
                      field.onChange(null);
                      setOpen(false);
                    }
                  }}
                >
                  <X className="h-4 w-4" />
                </span>
              ) : (
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              )}
            </Button>
          </FormControl>
        </PopoverTrigger>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[280px] p-0"
          align="start"
        >
          <Command shouldFilter={false}>
            <CommandInput
              className="h-8"
              placeholder="Caută mașină..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList className="max-h-[240px]">
              {isLoading && displayedCars.length === 0 ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <CommandEmpty>Nu s-a găsit nicio mașină.</CommandEmpty>
                  <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                    {displayedCars.map((car) => {
                      const rowNote = rowNotes?.get(car.id);
                      return (
                        <CommandItem
                          key={car.id}
                          value={car.id}
                          disabled={rowNote?.blocked}
                          onSelect={() => {
                            field.onChange(car.id);
                            setOpen(false);
                            setSearch('');
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4 shrink-0',
                              field.value === car.id ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="font-medium truncate">{getCarLabel(car)}</span>
                            {car.vin && (
                              <span className="text-xs text-muted-foreground truncate">
                                {car.vin}
                              </span>
                            )}
                            {rowNote && (
                              <span
                                className={cn(
                                  'text-xs truncate',
                                  rowNote.blocked ? 'text-destructive' : 'text-muted-foreground'
                                )}
                              >
                                {rowNote.note}
                              </span>
                            )}
                          </div>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <FormMessage />
    </FormItem>
  );
}
