import type { UseFormReturn } from 'react-hook-form';
import { Car } from 'lucide-react';

import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import { FormField } from '@/components/ui/form';
import {
  TestDriveFormFields,
  type TestDriveFormValues as TestDriveFieldValues,
} from '@/components/test-drives/TestDriveFormFields';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import type { Customer } from '@/hooks/useCustomers';
import type { TestDrivePageFormValues } from '@/hooks/useTestDriveForm';

interface TestDriveDetailsSectionProps {
  form: UseFormReturn<TestDrivePageFormValues>;
  customers: Customer[];
  allTestDrives: TestDriveWithRelations[];
  isEditMode: boolean;
  fixedCustomerId?: string;
  fixedCarId?: string;
  extraCarIds?: string[];
  editingTestDriveId?: string;
}

export function TestDriveDetailsSection({
  form,
  customers,
  allTestDrives,
  isEditMode,
  fixedCustomerId,
  fixedCarId,
  extraCarIds,
  editingTestDriveId,
}: TestDriveDetailsSectionProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Car className="h-4 w-4 text-primary" />
        Programare
      </p>

      <TestDriveFormFields
        form={form as unknown as UseFormReturn<TestDriveFieldValues>}
        fixedCarId={fixedCarId}
        customerSlot={
          <FormField
            control={form.control}
            name="customer_id"
            render={({ field }) => (
              <CustomerCombobox field={field} customers={customers} disabled={!!fixedCustomerId} />
            )}
          />
        }
        allTestDrives={allTestDrives}
        isEditMode={isEditMode}
        editingTestDriveId={editingTestDriveId}
        extraCarIds={extraCarIds}
        hideNotes
      />
    </div>
  );
}
