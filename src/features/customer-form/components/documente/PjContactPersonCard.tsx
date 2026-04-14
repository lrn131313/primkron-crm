import { AlertTriangle, Phone } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

export const PjContactPersonCard = () => {
  const { form, syncContactFromRepresentative } = useCustomerFormInstance();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Phone className="h-4 w-4 text-primary" />
        Persoană de Contact
      </h3>
      <FormField
        control={form.control}
        name="contact_same_as_representative"
        render={({ field }) => (
          <FormItem>
            <label
              className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
            >
              <Checkbox
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (checked) {
                    syncContactFromRepresentative(true);
                  }
                }}
              />
              <span className="text-sm leading-none">Aceeași cu reprezentantul legal</span>
            </label>
            {field.value && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                Câmpurile de contact se sincronizează automat cu reprezentantul legal și datele
                firmei.
              </p>
            )}
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="first_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Prenume</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="Alexandru" />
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
              <FormLabel>Nume</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="Marin" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="contact_phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Telefon Contact</FormLabel>
              <FormControl>
                <Input {...field} className="h-8 text-sm" placeholder="0740123456" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="contact_email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email Contact</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-8 text-sm"
                  type="email"
                  placeholder="contact@firma.ro"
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
