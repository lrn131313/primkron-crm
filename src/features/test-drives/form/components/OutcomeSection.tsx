import { Checkbox } from '@/components/ui/checkbox';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTestDriveFormInstance } from '@/features/test-drives/form/context/TestDriveFormContext';

/**
 * Status + Interes (2-col). The "Clientul este interesat" field uses the
 * INV-43 label-wrapper pattern (active vs inactive styling on the outer
 * `<label>`, not the FormItem) so clicking anywhere on the pill toggles
 * the checkbox.
 */
export function OutcomeSection() {
  const { form } = useTestDriveFormInstance();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <FormField
        control={form.control}
        name="status"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="text-sm">Status</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="scheduled">Programat</SelectItem>
                <SelectItem value="completed">Finalizat</SelectItem>
                <SelectItem value="cancelled">Anulat</SelectItem>
                <SelectItem value="no_show">Neprezentat</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="test_drive_interested"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel className="invisible hidden text-sm sm:block">Interes</FormLabel>
            <label
              className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${
                field.value
                  ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
                  : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'
              }`}
            >
              <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              <span className="text-sm leading-none">Clientul este interesat</span>
            </label>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
