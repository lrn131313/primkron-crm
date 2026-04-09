import type { UseFormReturn } from 'react-hook-form';

import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import type { TestDrivePageFormValues } from '@/hooks/useTestDriveForm';

import { TestDriveDetailsSection } from './TestDriveDetailsSection';

interface TestDriveFormContentProps {
  form: UseFormReturn<TestDrivePageFormValues>;
  isEditMode: boolean;
  allTestDrives: TestDriveWithRelations[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  extraCarIds?: string[];
  editingTestDriveId?: string;
}

export function TestDriveFormContent({
  form,
  isEditMode,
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
