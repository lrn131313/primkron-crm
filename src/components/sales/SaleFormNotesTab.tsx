import { NotebookPen } from 'lucide-react';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { useSaleFormInstance } from '@/features/sale-form/context/SaleFormContext';

export function SaleFormNotesTab() {
  const { form } = useSaleFormInstance();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <NotebookPen className="h-4 w-4 text-primary" />
          Note
        </h3>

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
                  className="min-h-[160px] resize-none text-sm bg-muted/30"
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
