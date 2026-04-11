import { Building2 } from 'lucide-react';

import { DuplicateFieldWarning } from '@/components/customers/DuplicateFieldWarning';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useCustomerFormInstance,
  useCustomerFormUi,
} from '@/features/customer-form/context/CustomerFormContext';
import { useNavigateToCustomer } from '@/features/customer-form/context/NavigateToCustomerContext';

const LEGAL_FORMS = ['SRL', 'SA', 'SNC', 'SCS', 'PFA', 'II', 'IF', 'SCA', 'RA', 'ONG'];

export const PjCompanySection = () => {
  const { form, syncContactFromRepresentative } = useCustomerFormInstance();
  const { onDuplicateFieldBlur, duplicateFieldWarnings, duplicateFieldChecking } =
    useCustomerFormUi();
  const onNavigateToDuplicate = useNavigateToCustomer();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Building2 className="h-4 w-4 text-primary" />
        Persoană Juridică
      </h3>
      <FormField
        control={form.control}
        name="company_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Denumire Firmă *</FormLabel>
            <FormControl>
              <Input {...field} className="h-9 text-sm" placeholder="Auto Service SRL" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="legal_form"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Formă Juridică</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Selectează" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {LEGAL_FORMS.map((lf) => (
                    <SelectItem key={lf} value={lf}>
                      {lf}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="cui"
          render={({ field }) => (
            <FormItem>
              <FormLabel>CUI *</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-9 text-sm"
                  placeholder="RO12345678"
                  autoComplete="off"
                  onBlur={(e) => {
                    field.onBlur();
                    onDuplicateFieldBlur?.('cui', e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
              <DuplicateFieldWarning
                warning={duplicateFieldWarnings?.cui}
                isChecking={duplicateFieldChecking?.cui}
                onNavigate={onNavigateToDuplicate}
              />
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
                  placeholder="office@firma.ro"
                  onChange={(e) => {
                    field.onChange(e);
                    syncContactFromRepresentative();
                  }}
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
                  onChange={(e) => {
                    field.onChange(e);
                    syncContactFromRepresentative();
                  }}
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
      <FormField
        control={form.control}
        name="reg_commerce"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nr. Reg. Comerțului</FormLabel>
            <FormControl>
              <Input {...field} className="h-9 text-sm" placeholder="J40/1234/2026" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="vat_payer"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border border-border/60 h-9 px-3 bg-background">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel className="font-medium leading-none cursor-pointer select-none text-sm">
              Plătitor TVA
            </FormLabel>
          </FormItem>
        )}
      />
    </div>
  );
};
