import { Check, Fingerprint, X } from 'lucide-react';

import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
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

export const PfCnpCard = () => {
  const {
    form,
    cnpStatus,
    setCnpStatus,
    cnpError,
    setCnpError,
    onDuplicateFieldBlur,
    duplicateFieldWarnings,
    duplicateFieldChecking,
    onNavigateToDuplicate,
  } = useCustomerFormContext();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Fingerprint className="h-4 w-4 text-primary" />
        Date de Identificare
      </h3>
      <FormField
        control={form.control}
        name="cnp"
        render={({ field }) => (
          <FormItem>
            <div className="flex justify-between">
              <div className="flex items-center gap-1.5">
                <FormLabel>CNP</FormLabel>
                {cnpStatus === 'valid' && <Check className="h-3.5 w-3.5 text-green-600" />}
                {cnpStatus === 'invalid' && <X className="h-3.5 w-3.5 text-red-500" />}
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
                    setCnpStatus('idle');
                    setCnpError('');
                    if (val.length < 13) {
                      form.setValue('birth_date', '', { shouldDirty: true });
                    }
                    return;
                  }
                  const result = validateCnp(val);
                  if (result.valid) {
                    setCnpStatus('valid');
                    setCnpError('');
                    if (result.birthDate) {
                      const bd = result.birthDate;
                      const yyyy = bd.getFullYear();
                      const mm = String(bd.getMonth() + 1).padStart(2, '0');
                      const dd = String(bd.getDate()).padStart(2, '0');
                      form.setValue('birth_date', `${yyyy}-${mm}-${dd}`, {
                        shouldDirty: true,
                      });
                    }
                    onDuplicateFieldBlur?.('cnp', val);
                  } else {
                    setCnpStatus('invalid');
                    setCnpError(result.error || 'CNP invalid');
                  }
                }}
                onBlur={(e) => {
                  field.onBlur();
                  if (e.target.value?.length === 13) {
                    onDuplicateFieldBlur?.('cnp', e.target.value);
                  }
                }}
              />
            </FormControl>
            {cnpStatus === 'invalid' && cnpError && (
              <p className="text-xs text-red-500">{cnpError}</p>
            )}
            <DuplicateFieldWarning
              warning={duplicateFieldWarnings?.cnp}
              isChecking={duplicateFieldChecking?.cnp}
              onNavigate={onNavigateToDuplicate}
            />
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="birth_date"
        render={({ field }) => (
          <FormItem className="min-w-0 overflow-hidden">
            <FormLabel>Data Naștere</FormLabel>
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
    </div>
  );
};
