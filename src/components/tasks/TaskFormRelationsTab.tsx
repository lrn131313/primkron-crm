import { Check, ChevronsUpDown, Link2, X } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';

import { type TaskFormValues } from './TaskFormFields';

interface TaskFormRelationsTabProps {
  form: UseFormReturn<TaskFormValues>;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
  alwaysIncludeCarId?: string | null;
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function TaskFormRelationsTab({
  form,
  fixedCustomerId,
  fixedCarId,
  alwaysIncludeCarId,
}: TaskFormRelationsTabProps) {
  const { customers = [] } = useCustomers();
  const { cars = [] } = useCars({});
  const [customerOpen, setCustomerOpen] = useState(false);
  const [carOpen, setCarOpen] = useState(false);

  const getCustomerDisplayName = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Fără nume';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Fără nume';
  };

  const availableCars = cars.filter(
    (car) => car.status === 'available' || car.id === alwaysIncludeCarId || car.id === fixedCarId
  );

  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Link2 className="h-4 w-4 text-primary" />
        Legături
      </p>

      <div className="space-y-3">
        <FormField
          control={form.control}
          name="related_customer_id"
          render={({ field }) => {
            const selectedCustomer = field.value
              ? customers.find((customer) => customer.id === field.value)
              : null;

            return (
              <FormItem>
                <FormLabel className="text-xs">Client</FormLabel>
                <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={customerOpen}
                        disabled={!!fixedCustomerId}
                        className={cn(
                          'h-9 w-full justify-between px-3 text-sm font-normal',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {selectedCustomer
                            ? getCustomerDisplayName(selectedCustomer)
                            : 'Selectează client...'}
                        </span>
                        {field.value && !fixedCustomerId ? (
                          <span
                            role="button"
                            tabIndex={0}
                            className="ml-2 shrink-0 opacity-50 hover:opacity-100 cursor-pointer"
                            onClick={(event) => {
                              event.stopPropagation();
                              event.preventDefault();
                              field.onChange(null);
                              setCustomerOpen(false);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.stopPropagation();
                                field.onChange(null);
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
                    <Command
                      filter={(value, search) =>
                        normalize(value).includes(normalize(search)) ? 1 : 0
                      }
                    >
                      <CommandInput placeholder="Caută client..." />
                      <CommandList className="max-h-[240px]">
                        <CommandEmpty>Niciun client găsit.</CommandEmpty>
                        <CommandGroup>
                          {customers.map((customer) => {
                            const name = getCustomerDisplayName(customer);
                            return (
                              <CommandItem
                                key={customer.id}
                                value={name}
                                onSelect={() => {
                                  field.onChange(customer.id);
                                  setCustomerOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4',
                                    field.value === customer.id ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                {name}
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            );
          }}
        />

        <FormField
          control={form.control}
          name="related_car_id"
          render={({ field }) => {
            const selectedCar = field.value
              ? availableCars.find((car) => car.id === field.value)
              : null;

            return (
              <FormItem>
                <FormLabel className="text-xs">Mașină</FormLabel>
                <Popover open={carOpen} onOpenChange={setCarOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={carOpen}
                        disabled={!!fixedCarId}
                        className={cn(
                          'h-9 w-full justify-between px-3 text-sm font-normal',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {selectedCar
                            ? `${selectedCar.make} ${selectedCar.model} (${selectedCar.year || ''})`
                            : 'Selectează mașină...'}
                        </span>
                        {field.value && !fixedCarId ? (
                          <span
                            role="button"
                            tabIndex={0}
                            className="ml-2 shrink-0 opacity-50 hover:opacity-100 cursor-pointer"
                            onClick={(event) => {
                              event.stopPropagation();
                              event.preventDefault();
                              field.onChange(null);
                              setCarOpen(false);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.stopPropagation();
                                field.onChange(null);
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
                    <Command
                      filter={(value, search) =>
                        normalize(value).includes(normalize(search)) ? 1 : 0
                      }
                    >
                      <CommandInput placeholder="Caută mașină..." />
                      <CommandList className="max-h-[240px]">
                        <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                        <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                          {availableCars.map((car) => {
                            const carTitle = `${car.make} ${car.model} (${car.year || ''})`;
                            const vinDisplay = car.vin || '';
                            const searchValue = `${carTitle} ${vinDisplay}`;

                            return (
                              <CommandItem
                                key={car.id}
                                value={searchValue}
                                onSelect={() => {
                                  field.onChange(car.id);
                                  setCarOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4 shrink-0',
                                    field.value === car.id ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                <div className="flex flex-col">
                                  <span className="font-medium">{carTitle}</span>
                                  {vinDisplay && (
                                    <span className="text-xs text-muted-foreground">
                                      {vinDisplay}
                                    </span>
                                  )}
                                </div>
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>
    </div>
  );
}
