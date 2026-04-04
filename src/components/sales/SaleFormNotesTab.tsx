import { NotebookPen } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import type { SaleFormValues } from '@/hooks/useSaleForm';

interface SaleFormNotesTabProps {
  form: UseFormReturn<SaleFormValues>;
}

export function SaleFormNotesTab({ form }: SaleFormNotesTabProps) {
  return (
    <div className="grid gap-6">
      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <NotebookPen className="h-4 w-4 text-primary" />
          Note
        </p>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Note interne</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  rows={8}
                  placeholder="Adaugă context comercial, observații sau pașii următori"
                  className="min-h-[160px] resize-none text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}
