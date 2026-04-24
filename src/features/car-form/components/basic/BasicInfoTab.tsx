import { Car as CarIcon, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { CarMakeCombobox } from '@/components/ui/car-make-combobox';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TabsContent } from '@/components/ui/tabs';
import { useCarFormInstance, useCarFormStock } from '@/features/car-form/context/CarFormContext';
import { CONDITIONS, STATUSES } from '@/hooks/useCarForm';

export function BasicInfoTab() {
  const { form, isEditMode } = useCarFormInstance();
  const { generateStock } = useCarFormStock();

  return (
    <TabsContent value="general" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CarIcon className="h-4 w-4 text-primary" />
          Informații de Bază
        </h3>

        <FormField
          control={form.control}
          name="vin"
          render={({ field }) => (
            <FormItem>
              <FormLabel>VIN *</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="WVWZZZ3CZWE123456"
                  className="h-8 text-sm uppercase"
                  maxLength={17}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="stock_number"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Număr Stoc *</FormLabel>
                <div className="flex gap-2">
                  <FormControl>
                    <Input {...field} placeholder="STK00001" className="h-8 text-sm" />
                  </FormControl>
                  {!isEditMode && generateStock && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0 h-8 w-8"
                      title="Generează automat din setări"
                      disabled={generateStock.isPending}
                      onClick={async () => {
                        try {
                          const nr = await generateStock.mutateAsync();
                          field.onChange(nr);
                        } catch {
                          toast.error('Eroare la generarea numărului de stoc');
                        }
                      }}
                    >
                      {generateStock.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="vehicle_condition"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Condiție *</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CONDITIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="make"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Marcă *</FormLabel>
                <FormControl>
                  <CarMakeCombobox
                    value={field.value}
                    onValueChange={field.onChange}
                    placeholder="Selectează marca..."
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="model"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Model *</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Golf" className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="year"
            render={({ field }) => (
              <FormItem>
                <FormLabel>An *</FormLabel>
                <FormControl>
                  <Input {...field} type="number" min={1900} max={2030} className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="trim"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Versiune (Trim)</FormLabel>
              <FormControl>
                <Input {...field} placeholder="R-Line, Sport, etc." className="h-8 text-sm" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </TabsContent>
  );
}
