import { CreditCard } from 'lucide-react';

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

export const PfIdentityCard = () => {
  const { form } = useCustomerFormInstance();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <CreditCard className="h-4 w-4 text-primary" />
        Carte de Identitate
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="id_series"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Serie CI</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="CJ" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="id_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Număr CI</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="123456" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          control={form.control}
          name="id_issued_by"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Emis de</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="ex: SPCLEP Brașov" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="id_issue_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data emiterii</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" type="date" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="id_expiry_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data expirării</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" type="date" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
