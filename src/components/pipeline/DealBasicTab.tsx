import { Check, ChevronsUpDown, User2 } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { type Car } from '@/hooks/useCars';
import { type Customer } from '@/hooks/useCustomers';
import { type TeamMember } from '@/hooks/useTeamMembers';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import { type DealFormValues, getDealCarLabel, getDealCustomerLabel } from '@/hooks/useDealForm';
import { cn } from '@/lib/utils';
import type { PipelineDeal } from '@/hooks/usePipeline';

interface DealBasicTabProps {
  form: UseFormReturn<DealFormValues>;
  deal: PipelineDeal | null;
  customers: Customer[];
  availableCars: Car[];
  teamMembers: TeamMember[];
  customerPopoverOpen: boolean;
  setCustomerPopoverOpen: (open: boolean) => void;
  carPopoverOpen: boolean;
  setCarPopoverOpen: (open: boolean) => void;
  defaultCustomerId?: string;
  defaultCarId?: string;
}

export const DealBasicTab = ({
  form,
  deal,
  customers,
  availableCars,
  teamMembers,
  customerPopoverOpen,
  setCustomerPopoverOpen,
  carPopoverOpen,
  setCarPopoverOpen,
  defaultCustomerId,
  defaultCarId,
}: DealBasicTabProps) => {
  return (
    <div className="space-y-4 rounded-md border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <User2 className="h-4 w-4 text-primary" />
        Informații
      </p>

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="customer_id"
          render={({ field }) => {
            const selectedCustomer = customers.find((customer) => customer.id === field.value);
            return (
              <FormItem>
                <FormLabel className="text-sm">Client *</FormLabel>
                <Popover
                  open={!defaultCustomerId && customerPopoverOpen}
                  onOpenChange={setCustomerPopoverOpen}
                >
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={!!deal || !!defaultCustomerId}
                        className={cn(
                          'h-9 w-full justify-between font-normal text-sm',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">
                          {field.value
                            ? selectedCustomer
                              ? getDealCustomerLabel(selectedCustomer)
                              : 'Selectează client'
                            : 'Selectează client'}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Caută client..." />
                      <CommandList>
                        <CommandEmpty>Niciun client găsit.</CommandEmpty>
                        <CommandGroup>
                          {customers.map((customer) => (
                            <CommandItem
                              key={customer.id}
                              value={getDealCustomerLabel(customer)}
                              onSelect={() => {
                                field.onChange(customer.id);
                                setCustomerPopoverOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  'mr-2 h-4 w-4',
                                  field.value === customer.id ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              {getDealCustomerLabel(customer)}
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
          }}
        />

        <FormField
          control={form.control}
          name="car_id"
          render={({ field }) => {
            const selectedCar = availableCars.find((car) => car.id === field.value);
            const buttonLabel = selectedCar
              ? `${getDealCarLabel(selectedCar)} - ${selectedCar.stock_number || '—'}`
              : 'Fără mașină';

            return (
              <FormItem>
                <FormLabel className="text-sm">Mașină (opțional)</FormLabel>
                <Popover open={!defaultCarId && carPopoverOpen} onOpenChange={setCarPopoverOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        disabled={!!defaultCarId}
                        className={cn(
                          'h-9 w-full justify-between font-normal text-sm',
                          !field.value && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">{buttonLabel}</span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Caută mașină..." />
                      <CommandList>
                        <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="fara-masina"
                            onSelect={() => {
                              field.onChange(null);
                              setCarPopoverOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                !field.value ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            Fără mașină
                          </CommandItem>
                          {availableCars.map((car) => {
                            const carLabel = `${getDealCarLabel(car)} - ${car.stock_number || '—'}`;
                            return (
                              <CommandItem
                                key={car.id}
                                value={carLabel}
                                onSelect={() => {
                                  field.onChange(car.id);
                                  setCarPopoverOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4',
                                    field.value === car.id ? 'opacity-100' : 'opacity-0'
                                  )}
                                />
                                {carLabel}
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

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="assigned_to"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Agent *</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Agent" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {(teamMembers || [])
                    .filter((member) => member.id && member.id.trim() !== '')
                    .map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="stage"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Stage *</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Stage" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {PIPELINE_STAGES.map((stage) => (
                    <SelectItem key={stage.value} value={stage.value}>
                      {stage.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
