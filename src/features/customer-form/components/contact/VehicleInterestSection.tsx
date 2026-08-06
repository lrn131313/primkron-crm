import { Car } from 'lucide-react';
import { useWatch } from 'react-hook-form';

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
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';
import { TRADE_IN_ACTIV } from '@/lib/features/launchScope';

export const VehicleInterestSection = () => {
  const { form } = useCustomerFormInstance();
  const tradeIn = useWatch({ control: form.control, name: 'trade_in' });

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Car className="h-4 w-4 text-primary" />
        Interes Vehicul
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="model_interes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Model interes</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="ex: Dacia Duster 2024" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="buget"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Buget (RON)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  className="h-8 text-sm"
                  placeholder="ex: 15000"
                  value={field.value ?? ''}
                  onChange={(e) =>
                    field.onChange(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="tip_finantare"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tip finanțare</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Selectează..." />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="leasing">Leasing</SelectItem>
                  <SelectItem value="credit_auto">Credit Auto</SelectItem>
                  <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="data_estimata_cumparare"
          render={({ field }) => (
            <FormItem className="min-w-0 overflow-hidden">
              <FormLabel>Data estimată cumpărare</FormLabel>
              <FormControl>
                <DatePicker
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Selectează data"
                  className="h-8"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      {/* Bifa de trade-in și descrierea ei sunt ASCUNSE prin comutatorul
          `TRADE_IN_ACTIV` (întrerupătorul de lansare) din
          `src/lib/features/launchScope.ts` — nu e cod mort, de acolo se
          reaprinde. Se ascunde doar ce se randează: schema Zod, starea
          formularului și mapperele rămân neatinse, ca bifa și descrierea deja
          salvate ale unui client vechi să se rescrie identic la următoarea
          editare, nu să se piardă tăcut.
          Cât timp e stins, „Competitor" rămâne singur pe rând, așa că grid-ul
          trece pe o coloană — altfel rămâne o jumătate de rând goală. La
          reaprindere se pune la loc pe două coloane. */}
      <div
        className={
          TRADE_IN_ACTIV ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'
        }
      >
        <FormField
          control={form.control}
          name="competitor"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Competitor</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="alt dealer/ofertă" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {TRADE_IN_ACTIV && (
          <FormField
            control={form.control}
            name="trade_in"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-transparent select-none">Trade-in</FormLabel>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">
                    Clientul are vehicul de dat la schimb
                  </span>
                </label>
              </FormItem>
            )}
          />
        )}
      </div>
      {TRADE_IN_ACTIV && tradeIn && (
        <FormField
          control={form.control}
          name="trade_in_descriere"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Descriere trade-in</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  className="text-sm min-h-[56px] resize-none"
                  placeholder="ex: Dacia Logan 2018, 80.000 km, stare bună"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
};
