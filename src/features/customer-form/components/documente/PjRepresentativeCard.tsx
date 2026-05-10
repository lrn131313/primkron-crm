import { UserCheck } from 'lucide-react';

import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { CnpField } from '@/features/customer-form/components/fields/CnpField';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

export const PjRepresentativeCard = () => {
  const { form, syncContactFromRepresentative } = useCustomerFormInstance();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <UserCheck className="h-4 w-4 text-primary" />
        Reprezentant Legal
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="representative_first_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Prenume</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-8 text-sm"
                  placeholder="Ion"
                  onChange={(e) => {
                    field.onChange(e);
                    syncContactFromRepresentative();
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="representative_last_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nume</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-8 text-sm"
                  placeholder="Popescu"
                  onChange={(e) => {
                    field.onChange(e);
                    syncContactFromRepresentative();
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="representative_position"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Funcție</FormLabel>
            <FormControl>
              <Input {...field} className="h-8 text-sm" placeholder="Administrator" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <CnpField
        name="representative_cnp"
        birthDateName="representative_birth_date"
        label="CNP Reprezentant"
      />
      <FormField
        control={form.control}
        name="representative_birth_date"
        render={({ field }) => (
          <FormItem className="min-w-0 overflow-hidden">
            <FormLabel>Data Naștere Reprezentant</FormLabel>
            <FormControl>
              <DatePicker
                value={field.value}
                onChange={field.onChange}
                placeholder="Selectează data"
                className="h-8"
                defaultMonth={new Date(new Date().getFullYear() - 30, 0)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="representative_id_series"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Serie CI</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-8 text-sm"
                  placeholder="BV"
                  maxLength={2}
                  onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="representative_id_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nr. CI</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-8 text-sm"
                  placeholder="123456"
                  maxLength={6}
                  onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ''))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          control={form.control}
          name="representative_id_issued_by"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Emis de</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="ex: SPCLEP Brașov" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="representative_id_issue_date"
          render={({ field }) => (
            <FormItem className="min-w-0 overflow-hidden">
              <FormLabel>Data emiterii</FormLabel>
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
        <FormField
          control={form.control}
          name="representative_id_expiry_date"
          render={({ field }) => (
            <FormItem className="min-w-0 overflow-hidden">
              <FormLabel>Data expirării</FormLabel>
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
      <FormField
        control={form.control}
        name="representative_driving_license"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nr. Permis Auto Reprezentant</FormLabel>
            <FormControl>
              <Input {...field} className="h-8 text-sm" placeholder="B-123456" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};
