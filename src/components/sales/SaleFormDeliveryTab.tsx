import { Truck } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useSaleFormInstance } from '@/features/sale-form/context/SaleFormContext';
import { SALE_DELIVERY_TYPES } from '@/features/sale-form/schema';

export function SaleFormDeliveryTab() {
  const { form } = useSaleFormInstance();
  const deliveryType = form.watch('delivery_type');
  const isFinanciallySecured = form.watch('is_financially_secured');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Truck className="h-4 w-4 text-primary" />
          Livrare
        </h3>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="delivery_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Tip livrare</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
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
              <FormItem className="flex flex-col">
                <FormLabel className="hidden text-sm sm:block sm:invisible">Finanțare</FormLabel>
                <label
                  htmlFor="sale-financially-secured"
                  className={`flex h-8 cursor-pointer items-center gap-3 rounded-md border px-3 transition-all ${isFinanciallySecured ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox
                    id="sale-financially-secured"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <span className="text-sm leading-none">Finanțare securizată</span>
                </label>
                <p className="text-xs text-muted-foreground mt-1">
                  Bifează dacă clientul are finanțare aprobată (leasing, credit auto).
                </p>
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
                  <DatePicker
                    value={field.value || ''}
                    onChange={field.onChange}
                    className="h-8 text-sm"
                  />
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
                  <DatePicker
                    value={field.value || ''}
                    onChange={field.onChange}
                    className="h-8 text-sm"
                  />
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
                    className="h-8 text-sm"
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
                  placeholder="Instrucțiuni, documente sau observații pentru livrare"
                  className="min-h-[96px] resize-none text-sm"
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
