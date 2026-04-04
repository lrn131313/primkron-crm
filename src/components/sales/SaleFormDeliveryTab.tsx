import { Truck } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SALE_DELIVERY_TYPES, type SaleFormValues } from '@/hooks/useSaleForm';

interface SaleFormDeliveryTabProps {
  form: UseFormReturn<SaleFormValues>;
}

export function SaleFormDeliveryTab({ form }: SaleFormDeliveryTabProps) {
  const deliveryType = form.watch('delivery_type');

  return (
    <div className="grid gap-6">
      <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Truck className="h-4 w-4 text-primary" />
          Livrare
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="delivery_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Tip livrare</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Selectează tipul de livrare" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {SALE_DELIVERY_TYPES.map((type) => (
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

          <FormField
            control={form.control}
            name="is_financially_secured"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center justify-between rounded-md border border-border/60 bg-white px-3 py-2.5 dark:bg-background">
                <div className="space-y-0.5">
                  <FormLabel className="text-sm">Finanțare securizată</FormLabel>
                  <p className="text-xs text-muted-foreground">
                    Marchează dacă finanțarea este confirmată.
                  </p>
                </div>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="estimated_delivery_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Livrare estimată</FormLabel>
                <FormControl>
                  <Input {...field} type="date" className="h-9 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="actual_delivery_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Livrat la</FormLabel>
                <FormControl>
                  <Input {...field} type="date" className="h-9 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {deliveryType === 'transport' && (
          <FormField
            control={form.control}
            name="delivery_address"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Adresă livrare</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Stradă, număr, localitate"
                    className="h-9 text-sm"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="delivery_notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Note livrare</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  rows={4}
                  placeholder="Instrucțiuni sau observații pentru livrare"
                  className="min-h-[104px] resize-none text-sm"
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
