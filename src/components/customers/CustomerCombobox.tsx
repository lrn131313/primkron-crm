import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type ControllerRenderProps } from 'react-hook-form';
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
import { useCustomers, useCustomerSearch } from '@/hooks/useCustomers';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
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
}

export function CustomerCombobox({ field, disabled = false }: CustomerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  // Fetch top 30 matching customers server-side (only when popover is open)
  const { data: searchResults = [], isLoading } = useCustomerSearch(debouncedSearch, {
    enabled: open,
  });

  // Resolve the currently-selected customer's label even if it isn't in the current search page
  const { customers: selectedById = [] } = useCustomers(
    field.value ? { customerId: field.value } : {}
  );
  const selectedFromResults = searchResults.find((c) => c.id === field.value);
  const selectedCustomer: CustomerLike | undefined =
    selectedFromResults ?? (field.value ? selectedById[0] : undefined);

  // Ensure the selected customer is always visible in the list so the check mark renders
  const displayedCustomers = useMemo<CustomerLike[]>(() => {
    if (!selectedCustomer) return searchResults;
    const alreadyPresent = searchResults.some((c) => c.id === selectedCustomer.id);
    return alreadyPresent ? searchResults : [selectedCustomer, ...searchResults];
  }, [searchResults, selectedCustomer]);

  return (
    <FormItem className="flex flex-col">
      <FormLabel className="text-sm">Client *</FormLabel>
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
                {selectedCustomer ? getCustomerLabel(selectedCustomer) : 'Selectează clientul'}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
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
                    {displayedCustomers.map((customer) => (
                      <CommandItem
                        key={customer.id}
                        value={customer.id}
                        onSelect={() => {
                          field.onChange(customer.id);
                          setOpen(false);
                          setSearch('');
                        }}
                      >
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4',
                            field.value === customer.id ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        {getCustomerLabel(customer)}
                      </CommandItem>
                    ))}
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
