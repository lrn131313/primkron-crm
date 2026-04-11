import { Landmark } from 'lucide-react';

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

export const PfBankAndLicenseCard = () => {
  const { form } = useCustomerFormInstance();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Landmark className="h-4 w-4 text-primary" />
        Permis și Date Bancare
      </h3>
      <FormField
        control={form.control}
        name="driving_license_number"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nr. Permis Auto</FormLabel>
            <FormControl>
              <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="bank"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Bancă</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="BCR" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="iban"
          render={({ field }) => (
            <FormItem>
              <FormLabel>IBAN</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-9 text-sm"
                  placeholder="RO49AAAA1B31007593840000"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
