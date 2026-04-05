import type { UseFormReturn } from 'react-hook-form';

import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import type { TestDrivePageFormValues } from '@/hooks/useTestDriveForm';
import type { Customer } from '@/hooks/useCustomers';

import { TestDriveDetailsSection } from './TestDriveDetailsSection';

interface TestDriveFormContentProps {
  form: UseFormReturn<TestDrivePageFormValues>;
  isEditMode: boolean;
  customers: Customer[];
  allTestDrives: TestDriveWithRelations[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  extraCarIds?: string[];
  editingTestDriveId?: string;
}

export function TestDriveFormContent({
  form,
  isEditMode,
  customers,
  allTestDrives,
  fixedCustomerId,
  fixedCarId,
  extraCarIds,
  editingTestDriveId,
}: TestDriveFormContentProps) {
  return (
    <div className="space-y-5 mt-4">
      <TestDriveDetailsSection
        form={form}
        customers={customers}
        allTestDrives={allTestDrives}
        isEditMode={isEditMode}
        fixedCustomerId={fixedCustomerId}
        fixedCarId={fixedCarId}
        extraCarIds={extraCarIds}
        editingTestDriveId={editingTestDriveId}
      />
    </div>
  );
}
