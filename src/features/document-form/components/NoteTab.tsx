import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { useDocumentFormInstance } from '@/features/document-form/context/DocumentFormContext';

export function NoteTab() {
  const { form } = useDocumentFormInstance();

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold">Note</h3>
      </div>

      <FormField
        control={form.control}
        name="notes"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Observații</FormLabel>
            <FormControl>
              <Textarea
                placeholder="Scrie observații despre acest document..."
                rows={6}
                maxLength={2000}
                className="bg-muted/30"
                {...field}
              />
            </FormControl>
            <FormMessage />
            <div className="flex justify-end">
              <span className="text-xs text-muted-foreground">
                {(field.value?.length ?? 0)}/2000
              </span>
            </div>
          </FormItem>
        )}
      />
    </div>
  );
}
