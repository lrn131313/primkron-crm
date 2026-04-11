import { Check, UserCheck, X } from 'lucide-react';

import { DatePicker } from '@/components/ui/date-picker';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCustomerFormContext } from '@/features/customer-form/context/CustomerFormContext';
import { validateCnp } from '@/lib/validateCnp';

export const PjRepresentativeCard = () => {
  const {
    form,
    repCnpStatus,
    setRepCnpStatus,
    repCnpError,
    setRepCnpError,
    syncContactFromRepresentative,
  } = useCustomerFormContext();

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
                  className="h-9 text-sm"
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
                  className="h-9 text-sm"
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
              <Input {...field} className="h-9 text-sm" placeholder="Administrator" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="representative_cnp"
        render={({ field }) => (
          <FormItem>
            <div className="flex justify-between">
              <div className="flex items-center gap-1.5">
                <FormLabel>CNP Reprezentant</FormLabel>
                {repCnpStatus === 'valid' && (
                  <Check className="h-3.5 w-3.5 text-green-600" />
                )}
                {repCnpStatus === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
              </div>
              <span
                className={`text-xs ${field.value?.length === 13 ? 'text-green-600' : 'text-muted-foreground'}`}
              >
                {field.value?.length || 0}/13
              </span>
            </div>
            <FormControl>
              <Input
                {...field}
                className="h-9 text-sm"
                placeholder="1850612123456"
                maxLength={13}
                onChange={(e) => {
                  field.onChange(e);
                  const val = e.target.value;
                  if (!val || val.length !== 13) {
                    setRepCnpStatus('idle');
                    setRepCnpError('');
                    if (val.length < 13) {
                      form.setValue('representative_birth_date', '', { shouldDirty: true });
                    }
                    return;
                  }
                  const result = validateCnp(val);
                  if (result.valid) {
                    setRepCnpStatus('valid');
                    setRepCnpError('');
                    if (result.birthDate) {
                      const bd = result.birthDate;
                      const yyyy = bd.getFullYear();
                      const mm = String(bd.getMonth() + 1).padStart(2, '0');
                      const dd = String(bd.getDate()).padStart(2, '0');
                      form.setValue('representative_birth_date', `${yyyy}-${mm}-${dd}`, {
                        shouldDirty: true,
                      });
                    }
                  } else {
                    setRepCnpStatus('invalid');
                    setRepCnpError(result.error || 'CNP invalid');
                  }
                }}
              />
            </FormControl>
            {repCnpStatus === 'invalid' && repCnpError && (
              <p className="text-xs text-red-500">{repCnpError}</p>
            )}
            <FormMessage />
          </FormItem>
        )}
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
                  className="h-9 text-sm"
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
                  className="h-9 text-sm"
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
                <Input {...field} className="h-9 text-sm" placeholder="ex: SPCLEP Brașov" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="representative_id_issue_date"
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
          name="representative_id_expiry_date"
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
      <FormField
        control={form.control}
        name="representative_driving_license"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nr. Permis Auto Reprezentant</FormLabel>
            <FormControl>
              <Input {...field} className="h-9 text-sm" placeholder="B-123456" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};
