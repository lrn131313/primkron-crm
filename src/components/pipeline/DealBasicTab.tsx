import { User2 } from 'lucide-react';

import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDealFormInstance, useDealFormUi } from '@/features/deal-form/context/DealFormContext';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';

export const DealBasicTab = () => {
  const { form, deal, teamMembers } = useDealFormInstance();
  const { defaultCustomerId, defaultCarId } = useDealFormUi();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <User2 className="h-4 w-4 text-primary" />
        Informații
      </p>

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="customer_id"
          render={({ field }) => (
            <CustomerCombobox
              field={field}
              label="Client *"
              placeholder="Selectează client"
              disabled={!!deal || !!defaultCustomerId}
            />
          )}
        />

        <FormField
          control={form.control}
          name="car_id"
          render={({ field }) => (
            <CarCombobox
              field={field}
              label="Mașină (opțional)"
              placeholder="Fără mașină"
              disabled={!!defaultCarId}
              clearable
            />
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-4">
        <FormField
          control={form.control}
          name="assigned_to"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Agent *</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Agent" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {(teamMembers || [])
                    .filter((member) => member.id && member.id.trim() !== '')
                    .map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.full_name}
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
          name="stage"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Etapă *</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Etapă" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {PIPELINE_STAGES.map((stage) => (
                    <SelectItem key={stage.value} value={stage.value}>
                      {stage.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
};
