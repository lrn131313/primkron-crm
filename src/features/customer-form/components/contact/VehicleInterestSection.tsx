import { Car } from 'lucide-react';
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
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

export const VehicleInterestSection = () => {
  const { form } = useCustomerFormInstance();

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
      {/* 🔁 Aici stăteau bifa „Clientul are vehicul de dat la schimb" și
          descrierea ei, stinse printr-un comutator de lansare. Mașina primită la
          schimb a ieșit din produs pe 17 aug 2026, la cererea ownerului:
          coloanele nu mai există în bază, deci nici câmpurile. „Competitor"
          rămâne singur pe rând. */}
      <div className="grid grid-cols-1 gap-4">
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
      </div>
    </div>
  );
};
