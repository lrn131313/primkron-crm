import { Check, ChevronsUpDown, X } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from '@/hooks/useTasks';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

export const taskFormSchema = z.object({
  title: z.string().min(1, 'Titlul este obligatoriu'),
  description: z.string().optional(),
  status: z.string().default('pending'),
  priority: z.string().default('medium'),
  task_type: z.string().default('other'),
  due_date: z.date().optional().nullable(),
  assigned_to: z.array(z.string()).min(1, 'Selectează cel puțin un agent'),
  related_customer_id: z.string().optional().nullable(),
  related_car_id: z.string().optional().nullable(),
  recurrence_type: z.string().default('none'),
  recurrence_interval: z.number().min(1).default(1),
  recurrence_end_date: z.date().optional().nullable(),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

interface TaskFormFieldsProps {
  form: UseFormReturn<TaskFormValues>;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
  /** Car ID to always include in the available cars list (e.g. already-linked car) */
  alwaysIncludeCarId?: string | null;
  /** Compact mode for dialog usage — smaller inputs, denser layout */
  compact?: boolean;
}

// Diacritic + case insensitive filter for Command/cmdk
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const normalizeFilter = (value: string, search: string) => {
  if (normalize(value).includes(normalize(search))) return 1;
  return 0;
};

export function TaskFormFields({
  form,
  fixedCustomerId,
  fixedCarId,
  alwaysIncludeCarId,
  compact,
}: TaskFormFieldsProps) {
  const { members } = useTeamMembers();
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
    <>
      {/* Title */}
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Titlu *</FormLabel>
            <FormControl>
              <Input
                className={compact ? 'h-8' : undefined}
                placeholder="Ex: Sună clientul pentru follow-up"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Description */}
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Descriere</FormLabel>
            <FormControl>
              <Textarea
                placeholder="Detalii suplimentare..."
                className={compact ? 'resize-none min-h-[56px]' : 'resize-none'}
                rows={compact ? 2 : 3}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className={compact ? 'grid grid-cols-3 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
        {/* Status */}
        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Status</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className={compact ? 'h-8' : undefined}>
                    <SelectValue placeholder="Selectează" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TASK_STATUSES.map((status) => (
                    <SelectItem key={status.value} value={status.value}>
                      {status.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Priority */}
        <FormField
          control={form.control}
          name="priority"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Prioritate</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className={compact ? 'h-8' : undefined}>
                    <SelectValue placeholder="Selectează" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TASK_PRIORITIES.map((priority) => (
                    <SelectItem key={priority.value} value={priority.value}>
                      {priority.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Tip Task — in compact: same row as status/priority */}
        {compact && (
          <FormField
            control={form.control}
            name="task_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tip</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TASK_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>

      {/* Tip Task — full width on non-compact */}
      {!compact && (
        <FormField
          control={form.control}
          name="task_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tip Task</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selectează" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TASK_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {/* Data și Ora + Agent */}
      <div
        className={
          compact
            ? 'grid grid-cols-2 gap-3 items-end'
            : 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-end'
        }
      >
        {/* Due Date & Time */}
        <FormField
          control={form.control}
          name="due_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Data și Ora</FormLabel>
              <FormControl>
                <DateTimePicker
                  value={field.value || undefined}
                  onChange={(date) => field.onChange(date || null)}
                  placeholder="Selectează data și ora"
                  minHour={6}
                  maxHour={22}
                  maxMinute={0}
                  className={compact ? 'h-8' : undefined}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Agent (assigned_to) - Multi-select */}
        <FormField
          control={form.control}
          name="assigned_to"
          render={({ field }) => {
            const getSelectedText = () => {
              if (field.value.length === 0) return 'Selectează agent';
              if (field.value.length === 1) {
                const member = members.find((m) => m.id === field.value[0]);
                return member?.full_name || '1 agent';
              }
              const names = field.value
                .slice(0, 2)
                .map((id) => members.find((m) => m.id === id)?.full_name.split(' ')[0]);
              const remaining = field.value.length - 2;
              return `${names.join(', ')}${remaining > 0 ? ` +${remaining}` : ''}`;
            };

            return (
              <FormItem>
                <FormLabel>Agent *</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        className={cn(
                          'w-full justify-between font-normal',
                          compact && 'h-8',
                          field.value.length === 0 && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">{getSelectedText()}</span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <ScrollArea className="max-h-[200px]">
                      <div className="p-1">
                        {members.map((member) => {
                          const isSelected = field.value.includes(member.id);
                          return (
                            <div
                              key={member.id}
                              className={cn(
                                'flex items-center gap-3 px-2 py-1.5 rounded-sm cursor-pointer transition-colors hover:bg-accent'
                              )}
                              onClick={() => {
                                if (isSelected) {
                                  field.onChange(
                                    field.value.filter((id: string) => id !== member.id)
                                  );
                                } else {
                                  field.onChange([...field.value, member.id]);
                                }
                              }}
                            >
                              <Checkbox checked={isSelected} className="pointer-events-none" />
                              <span className="text-sm">{member.full_name}</span>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>

      {/* Multi-agent notice — outside the grid to avoid layout break */}
      {form.watch('assigned_to')?.length > 1 && (
        <p className="text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2 border border-border/40">
          Se vor crea {form.watch('assigned_to').length} sarcini separate, câte una pentru fiecare
          agent selectat.
        </p>
      )}

      <Separator />

      <p className="text-sm text-muted-foreground">Legături (opțional)</p>

      <div className={compact ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
        {/* Related Customer - Combobox */}
        <FormField
          control={form.control}
          name="related_customer_id"
          render={({ field }) => {
            const selectedCustomer = field.value
              ? customers.find((c) => c.id === field.value)
              : null;
            return (
              <FormItem>
                <FormLabel>Client</FormLabel>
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
                          'w-full justify-between font-normal',
                          compact && 'h-8',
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
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              field.onChange(null);
                              setCustomerOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.stopPropagation();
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
                    <Command filter={normalizeFilter}>
                      <CommandInput placeholder="Caută client..." />
                      <CommandList className="max-h-[240px]">
                        <CommandEmpty>Niciun client găsit.</CommandEmpty>
                        <CommandGroup>
                          {customers.map((c) => {
                            const name = getCustomerDisplayName(c);
                            return (
                              <CommandItem
                                key={c.id}
                                value={name}
                                onSelect={() => {
                                  field.onChange(c.id);
                                  setCustomerOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4',
                                    field.value === c.id ? 'opacity-100' : 'opacity-0'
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

        {/* Related Car - Combobox */}
        <FormField
          control={form.control}
          name="related_car_id"
          render={({ field }) => {
            const selectedCar = field.value
              ? availableCars.find((c) => c.id === field.value)
              : null;
            return (
              <FormItem>
                <FormLabel>Mașină</FormLabel>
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
                          'w-full justify-between font-normal',
                          compact && 'h-8',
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
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              field.onChange(null);
                              setCarOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.stopPropagation();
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
                    <Command filter={normalizeFilter}>
                      <CommandInput placeholder="Caută mașină..." />
                      <CommandList className="max-h-[240px]">
                        <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                        <CommandGroup className="[&_[cmdk-item]+[cmdk-item]]:border-t [&_[cmdk-item]+[cmdk-item]]:border-border/40">
                          {availableCars.map((c) => {
                            const carTitle = `${c.make} ${c.model} (${c.year || ''})`;
                            const vinDisplay = c.vin || '';
                            const searchValue = `${carTitle} ${vinDisplay}`;
                            return (
                              <CommandItem
                                key={c.id}
                                value={searchValue}
                                onSelect={() => {
                                  field.onChange(c.id);
                                  setCarOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    'mr-2 h-4 w-4 shrink-0',
                                    field.value === c.id ? 'opacity-100' : 'opacity-0'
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
    </>
  );
}
