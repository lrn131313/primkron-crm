import { Fingerprint } from 'lucide-react';

import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { CnpField } from '@/features/customer-form/components/fields/CnpField';
import {
  useCustomerFormInstance,
  useCustomerFormUi,
} from '@/features/customer-form/context/CustomerFormContext';
import { useNavigateToCustomer } from '@/features/customer-form/context/NavigateToCustomerContext';

export const PfCnpCard = () => {
  const { form } = useCustomerFormInstance();
  const { onDuplicateFieldBlur, duplicateFieldWarnings, duplicateFieldChecking } =
    useCustomerFormUi();
  const onNavigateToDuplicate = useNavigateToCustomer();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Fingerprint className="h-4 w-4 text-primary" />
        Date de Identificare
      </h3>
      <CnpField
        name="cnp"
        birthDateName="birth_date"
        label="CNP"
        onCnpBlur={(val) => onDuplicateFieldBlur?.('cnp', val)}
      >
        <DuplicateFieldWarning
          warning={duplicateFieldWarnings?.cnp}
          isChecking={duplicateFieldChecking?.cnp}
          onNavigate={onNavigateToDuplicate}
        />
      </CnpField>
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
                className="h-8"
                defaultMonth={new Date(new Date().getFullYear() - 30, 0)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};
