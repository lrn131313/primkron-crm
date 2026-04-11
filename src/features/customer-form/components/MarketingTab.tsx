import { Megaphone } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import { FormField, FormItem, FormMessage } from '@/components/ui/form';
import { TabsContent } from '@/components/ui/tabs';
import { useCustomerFormInstance } from '@/features/customer-form/context/CustomerFormContext';

const MARKETING_CHANNELS = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'phone', label: 'Telefon' },
] as const;

/**
 * Marketing consent tab. Reads `form` from CustomerFormContext and
 * watches `marketing_consent` locally so the channels subform only
 * re-renders on that flip, not on every keystroke elsewhere.
 */
export const MarketingTab = () => {
  const { form } = useCustomerFormInstance();
  const marketingConsent = form.watch('marketing_consent');

  return (
    <TabsContent
      value="marketing"
      className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
    >
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-primary" />
          Preferințe Marketing
        </h3>
        <FormField
          control={form.control}
          name="marketing_consent"
          render={({ field }) => (
            <FormItem>
              <label
                className={`block rounded-md border p-4 cursor-pointer transition-all ${marketingConsent ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
              >
                <div className="flex items-start space-x-3">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (!checked) {
                        form.setValue('marketing_consent_channels', [], {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <span className="text-sm font-medium leading-tight">
                      Accept comunicări de marketing
                    </span>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Clientul acceptă să primească comunicări promoționale și oferte comerciale.
                    </p>
                  </div>
                </div>
              </label>
              <FormMessage />
            </FormItem>
          )}
        />
        {marketingConsent && (
          <FormField
            control={form.control}
            name="marketing_consent_channels"
            render={({ field }) => (
              <FormItem className="ml-7 space-y-2">
                <p className="text-xs text-muted-foreground font-medium">Canale acceptate:</p>
                {MARKETING_CHANNELS.map((channel) => (
                  <label key={channel.value} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={field.value?.includes(channel.value) || false}
                      onCheckedChange={(checked) => {
                        const current = field.value || [];
                        if (checked) {
                          field.onChange([...current, channel.value]);
                        } else {
                          field.onChange(current.filter((c) => c !== channel.value));
                        }
                      }}
                    />
                    <span className="text-sm">{channel.label}</span>
                  </label>
                ))}
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>
    </TabsContent>
  );
};

export default MarketingTab;
