import { CalendarClock, Check, ChevronsUpDown } from 'lucide-react';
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
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

import { type TaskFormValues } from '../TaskFormFields';

interface TaskFormSchedulingSectionProps {
  form: UseFormReturn<TaskFormValues>;
}

export function TaskFormSchedulingSection({ form }: TaskFormSchedulingSectionProps) {
  const { members } = useTeamMembers();
  const [assigneesOpen, setAssigneesOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-primary" />
        Programare
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <FormField
          control={form.control}
          name="due_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Data și Ora</FormLabel>
              <FormControl>
                <DateTimePicker
                  value={field.value || undefined}
                  onChange={(date) => field.onChange(date || null)}
                  placeholder="Selectează data și ora"
                  minHour={6}
                  maxHour={22}
                  maxMinute={0}
                  className="h-8"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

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
                <FormLabel className="text-sm">Agent *</FormLabel>
                <Popover open={assigneesOpen} onOpenChange={setAssigneesOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        className={cn(
                          'h-8 w-full justify-between px-3 text-sm font-normal',
                          field.value.length === 0 && 'text-muted-foreground'
                        )}
                      >
                        <span className="truncate">{getSelectedText()}</span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <ScrollArea className="max-h-[220px]">
                      <Command
                        filter={(value, search) =>
                          value
                            .toLowerCase()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .includes(
                              search
                                .toLowerCase()
                                .normalize('NFD')
                                .replace(/[\u0300-\u036f]/g, '')
                            )
                            ? 1
                            : 0
                        }
                      >
                        <CommandInput placeholder="Caută agent..." />
                        <CommandList>
                          <CommandEmpty>Niciun agent găsit.</CommandEmpty>
                          <CommandGroup>
                            {members.map((member) => {
                              const isSelected = field.value.includes(member.id);
                              return (
                                <CommandItem
                                  key={member.id}
                                  value={member.full_name}
                                  onSelect={() => {
                                    if (isSelected) {
                                      field.onChange(field.value.filter((id) => id !== member.id));
                                    } else {
                                      field.onChange([...field.value, member.id]);
                                    }
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      isSelected ? 'opacity-100' : 'opacity-0'
                                    )}
                                  />
                                  {member.full_name}
                                </CommandItem>
                              );
                            })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </ScrollArea>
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
