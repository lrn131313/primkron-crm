import { ClipboardList } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import { type TaskFormValues } from '../TaskFormFields';

interface TaskFormBasicsSectionProps {
  form: UseFormReturn<TaskFormValues>;
}

export function TaskFormBasicsSection({ form }: TaskFormBasicsSectionProps) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-primary" />
        Detalii task
      </h3>

      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-sm">Titlu *</FormLabel>
            <FormControl>
              <Input
                {...field}
                placeholder="Ex: Sună clientul pentru follow-up"
                className="h-8 text-sm"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-sm">Descriere</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                placeholder="Detalii suplimentare..."
                rows={3}
                className="min-h-[88px] resize-none text-sm"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
