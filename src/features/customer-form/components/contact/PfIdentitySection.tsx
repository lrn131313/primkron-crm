import { User2 } from 'lucide-react';

import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  useCustomerFormInstance,
  useCustomerFormUi,
} from '@/features/customer-form/context/CustomerFormContext';
import { useNavigateToCustomer } from '@/features/customer-form/context/NavigateToCustomerContext';

export const PfIdentitySection = () => {
  const { form } = useCustomerFormInstance();
  const { onDuplicateFieldBlur, duplicateFieldWarnings, duplicateFieldChecking } =
    useCustomerFormUi();
  const onNavigateToDuplicate = useNavigateToCustomer();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <User2 className="h-4 w-4 text-primary" />
        Persoană Fizică
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="first_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Prenume *</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="Ion" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="last_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nume *</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="Popescu" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email *</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-9 text-sm"
                  type="email"
                  placeholder="ion@email.com"
                  onBlur={(e) => {
                    field.onBlur();
                    onDuplicateFieldBlur?.('email', e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
              <DuplicateFieldWarning
                warning={duplicateFieldWarnings?.email}
                isChecking={duplicateFieldChecking?.email}
                onNavigate={onNavigateToDuplicate}
              />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Telefon *</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-9 text-sm"
                  placeholder="0740123456"
                  onBlur={(e) => {
                    field.onBlur();
                    onDuplicateFieldBlur?.('phone', e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
              <DuplicateFieldWarning
                warning={duplicateFieldWarnings?.phone}
                isChecking={duplicateFieldChecking?.phone}
                onNavigate={onNavigateToDuplicate}
              />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="secondary_phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Telefon Secundar</FormLabel>
              <FormControl>
                <Input {...field} className="h-9 text-sm" placeholder="0740..." />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
