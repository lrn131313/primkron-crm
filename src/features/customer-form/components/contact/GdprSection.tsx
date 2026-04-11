import { Check, ShieldCheck } from 'lucide-react';
import { useWatch } from 'react-hook-form';

import { Checkbox } from '@/components/ui/checkbox';
import { FormField, FormItem, FormMessage } from '@/components/ui/form';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';
import { safeFormatDate } from '@/lib/utils';

export const GdprSection = () => {
  const { form, customer } = useCustomerFormInstance();
  const gdprConsent = useWatch({ control: form.control, name: 'gdpr_consent' });

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-primary" />
        Protecția Datelor (GDPR)
      </h3>
      <FormField
        control={form.control}
        name="gdpr_consent"
        render={({ field }) => (
          <FormItem>
            <label
              className={`block rounded-md border cursor-pointer transition-all p-4 ${gdprConsent ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
            >
              <div className="flex items-start space-x-3">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="mt-0.5"
                />
                <div className="space-y-1">
                  <span className="text-sm font-medium leading-tight">
                    Consimțământ prelucrare date
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Clientul acceptă prelucrarea datelor personale (inclusiv CNP, conform Legii
                    190/2018) în scopul gestionării relației comerciale, ofertării de vehicule
                    și servicii post-vânzare. Consimțământul poate fi retras oricând.
                  </p>
                  {gdprConsent && (
                    <p className="text-xs text-green-600 dark:text-green-400 font-medium flex items-center gap-1 mt-1">
                      <Check className="h-3 w-3" />
                      {customer?.gdpr_consent_date
                        ? `Acord valabil din ${safeFormatDate(customer.gdpr_consent_date, 'dd MMMM yyyy')}`
                        : 'Consimțământ acordat — se salvează la creare'}
                    </p>
                  )}
                </div>
              </div>
            </label>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};
