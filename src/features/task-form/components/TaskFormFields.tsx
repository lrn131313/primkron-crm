import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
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
import { useDestinatariPermisi } from '@/features/task-form/hooks/useDestinatariPermisi';
import { type TaskFormValues, taskFormSchema } from '@/features/task-form/schema';
import { TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

// Re-export so call-sites that import the dialog wrapper can pick up the
// schema + value type from a single module.
export { type TaskFormValues, taskFormSchema };

interface TaskFormFieldsProps {
  form: UseFormReturn<TaskFormValues>;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
  /** Car ID to always include in the available cars list (e.g. already-linked car) */
  alwaysIncludeCarId?: string | null;
  /** Compact mode for dialog usage — smaller inputs, denser layout */
  compact?: boolean;
}

export function TaskFormFields({
  form,
  fixedCustomerId,
  fixedCarId,
  alwaysIncludeCarId: _alwaysIncludeCarId,
  compact,
}: TaskFormFieldsProps) {
  // Agentul își dă de lucru doar sieși — lista de bifat se strânge la el
  // singur. Numele deja puse de patron se citesc din `totiMembrii`, ca să nu
  // se vadă „1 agent" în loc de om.
  const { membri, totiMembrii, indiciu } = useDestinatariPermisi();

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

      {/* Status + Prioritate — 2 cols on desktop */}
      <div
        className={
          compact
            ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
            : 'grid grid-cols-1 sm:grid-cols-2 gap-4'
        }
      >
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
      </div>

      {/* Tip + Agent — 2 cols on desktop */}
      <div
        className={
          compact
            ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 items-end'
            : 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-end'
        }
      >
        {/* Tip Task */}
        <FormField
          control={form.control}
          name="task_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tip</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className={compact ? 'h-8' : undefined}>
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

        {/* Agent (assigned_to) - Multi-select */}
        <FormField
          control={form.control}
          name="assigned_to"
          render={({ field }) => {
            const getSelectedText = () => {
              if (field.value.length === 0) return 'Selectează agent';
              if (field.value.length === 1) {
                const member = totiMembrii.find((m) => m.id === field.value[0]);
                return member?.full_name || '1 agent';
              }
              const names = field.value
                .slice(0, 2)
                .map((id) => totiMembrii.find((m) => m.id === id)?.full_name.split(' ')[0]);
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
                        {membri.map((member) => {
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
                {indiciu && <p className="text-xs text-muted-foreground">{indiciu}</p>}
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>

      {/* Data și Ora — full width */}
      <FormField
        control={form.control}
        name="due_date"
        render={({ field }) => (
          <FormItem>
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

      <div
        className={
          compact && !fixedCustomerId ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'
        }
      >
        {/* Related Customer - Combobox (hidden when customer is fixed) */}
        {!fixedCustomerId && (
          <FormField
            control={form.control}
            name="related_customer_id"
            render={({ field }) => (
              <CustomerCombobox
                field={field}
                label="Client"
                placeholder="Selectează client..."
                clearable
              />
            )}
          />
        )}

        {/* Related Car - Combobox */}
        <FormField
          control={form.control}
          name="related_car_id"
          render={({ field }) => (
            <CarCombobox
              field={field}
              disabled={!!fixedCarId}
              placeholder="Selectează mașină..."
              clearable={!fixedCarId}
            />
          )}
        />
      </div>
    </>
  );
}
