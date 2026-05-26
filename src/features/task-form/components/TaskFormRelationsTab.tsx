import { Link2 } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { CarCombobox } from '@/components/cars/CarCombobox';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { FormField } from '@/components/ui/form';

import type { TaskFormValues } from './TaskFormFields';

interface TaskFormRelationsTabProps {
  form: UseFormReturn<TaskFormValues>;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
  /** @deprecated CarCombobox now resolves the selected car by ID automatically */
  alwaysIncludeCarId?: string | null;
}

export function TaskFormRelationsTab({
  form,
  fixedCustomerId,
  fixedCarId,
}: TaskFormRelationsTabProps) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Link2 className="h-4 w-4 text-primary" />
        Legături
      </h3>

      <div className="space-y-3">
        <FormField
          control={form.control}
          name="related_customer_id"
          render={({ field }) => (
            <CustomerCombobox
              field={field}
              label="Client"
              placeholder="Selectează client..."
              disabled={!!fixedCustomerId}
              clearable={!fixedCustomerId}
            />
          )}
        />

        <FormField
          control={form.control}
          name="related_car_id"
          render={({ field }) => (
            <CarCombobox
              field={field}
              disabled={!!fixedCarId}
              placeholder="Selectează mașină..."
              clearable={!fixedCarId}
            />
          )}
        />
      </div>
    </div>
  );
}
