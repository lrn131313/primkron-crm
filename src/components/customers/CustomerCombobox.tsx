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
import { useCustomerById, useCustomerSearch } from '@/hooks/useCustomers';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { ComboboxRowNotes } from '@/lib/comboboxRowNotes';
import { cn } from '@/lib/utils';

type CustomerLike = {
  id: string;
  customer_type: string;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
};

function getCustomerLabel(customer: CustomerLike): string {
  if (customer.customer_type === 'business') {
    return customer.company_name || customer.email || '';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email || '';
}

interface CustomerComboboxProps {
  field: ControllerRenderProps<any, any>;
  disabled?: boolean;
  /** Form label text. Default: "Client *" */
  label?: string;
  /** Trigger button placeholder when nothing is selected. Default: "Selectează clientul" */
  placeholder?: string;
  /** Show an X clear button when a value is selected. Default: false */
  clearable?: boolean;
  /**
   * Optional per-row notes keyed by customer id. `blocked` rows render
   * disabled with the reason, so a dead-end pick is visible up front. Absent →
   * the list behaves exactly as before (this component has 6 consumers).
   */
  rowNotes?: ComboboxRowNotes;
}

export function CustomerCombobox({
  field,
  disabled = false,
  label = 'Client *',
  placeholder = 'Selectează clientul',
  clearable = false,
  rowNotes,
}: CustomerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  // Fetch top 30 matching customers server-side (only when popover is open)
  const { data: searchResults = [], isLoading } = useCustomerSearch(debouncedSearch, {
    enabled: open,
  });

  // Resolve the currently-selected customer's label even if it isn't in the
  // current search page. `useCustomerById` is gated by `enabled: !!id`, so
  // passing a falsy field.value does NOT trigger any query.
  const { customer: customerById } = useCustomerById(field.value || undefined);
  const selectedFromResults = searchResults.find((c) => c.id === field.value);
  const selectedCustomer: CustomerLike | undefined =
    selectedFromResults ?? (field.value ? (customerById ?? undefined) : undefined);

  // Ensure the selected customer is always visible in the list so the check mark renders
  const displayedCustomers = useMemo<CustomerLike[]>(() => {
    if (!selectedCustomer) return searchResults;
    const alreadyPresent = searchResults.some((c) => c.id === selectedCustomer.id);
    return alreadyPresent ? searchResults : [selectedCustomer, ...searchResults];
  }, [searchResults, selectedCustomer]);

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
                {selectedCustomer ? getCustomerLabel(selectedCustomer) : placeholder}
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
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              className="h-8"
              placeholder="Caută client..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {isLoading && displayedCustomers.length === 0 ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                  <CommandGroup>
                    {displayedCustomers.map((customer) => {
                      const rowNote = rowNotes?.get(customer.id);
                      return (
                        <CommandItem
                          key={customer.id}
                          value={customer.id}
                          disabled={rowNote?.blocked}
                          onSelect={() => {
                            field.onChange(customer.id);
                            setOpen(false);
                            setSearch('');
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4 shrink-0',
                              field.value === customer.id ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="truncate">{getCustomerLabel(customer)}</span>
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
