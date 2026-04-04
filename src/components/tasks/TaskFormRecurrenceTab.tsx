import { CalendarClock, Repeat } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { type TaskFormValues } from './TaskFormFields';

interface TaskFormRecurrenceTabProps {
  form: UseFormReturn<TaskFormValues>;
}

const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Fără recurență' },
  { value: 'daily', label: 'Zilnic' },
  { value: 'weekly', label: 'Săptămânal' },
  { value: 'monthly', label: 'Lunar' },
] as const;

export function TaskFormRecurrenceTab({ form }: TaskFormRecurrenceTabProps) {
  const recurrenceType = form.watch('recurrence_type');

  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Repeat className="h-4 w-4 text-primary" />
        Recurență
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          control={form.control}
          name="recurrence_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs">Frecvență</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Selectează" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {RECURRENCE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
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
          name="recurrence_interval"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs">Interval</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={1}
                  className="h-9 text-sm"
                  value={field.value ?? 1}
                  onChange={(event) => field.onChange(Number(event.target.value) || 1)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="recurrence_end_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs">Până la</FormLabel>
              <FormControl>
                <DateTimePicker
                  value={field.value || undefined}
                  onChange={(date) => field.onChange(date || null)}
                  placeholder="Selectează data"
                  className="h-9"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="rounded-md border border-border/60 bg-background/70 px-3 py-2 text-xs text-muted-foreground">
        {recurrenceType === 'none' ? (
          <span>Task-ul va rămâne unic.</span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" />
            Task-ul se va repeta{' '}
            {RECURRENCE_OPTIONS.find((o) => o.value === recurrenceType)?.label.toLowerCase()}.
          </span>
        )}
      </div>
    </div>
  );
}
