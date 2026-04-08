import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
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
import { cn } from '@/lib/utils';

type Customer = {
  id: string;
  customer_type: string;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
};

function getCustomerLabel(customer: Customer): string {
  if (customer.customer_type === 'business') {
    return customer.company_name || customer.email || '';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email || '';
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

interface CustomerComboboxProps {
  field: ControllerRenderProps<any, any>;
  customers: Customer[];
  disabled?: boolean;
}

export function CustomerCombobox({ field, customers, disabled = false }: CustomerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedCustomer = customers.find((c) => c.id === field.value);
  const filteredCustomers = search
    ? customers.filter((c) => normalize(getCustomerLabel(c)).includes(normalize(search)))
    : customers;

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
            <CommandInput className="h-8" placeholder="Caută client..." value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
              <CommandGroup>
                {filteredCustomers.map((customer) => (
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
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <FormMessage />
    </FormItem>
  );
}
