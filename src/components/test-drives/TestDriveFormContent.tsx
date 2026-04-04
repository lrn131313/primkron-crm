import { Fragment } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Check } from 'lucide-react';

import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import {
  TEST_DRIVE_FORM_STEPS,
  TEST_DRIVE_FORM_TABS,
  type TestDriveFormTab,
  type TestDrivePageFormValues,
} from '@/hooks/useTestDriveForm';
import { cn } from '@/lib/utils';

import { TestDriveDetailsSection } from './TestDriveDetailsSection';
import { TestDriveNotesSection } from './TestDriveNotesSection';
import type { Customer } from '@/hooks/useCustomers';

interface TestDriveFormContentProps {
  form: UseFormReturn<TestDrivePageFormValues>;
  activeTab: TestDriveFormTab;
  onTabChange: (tab: string) => void;
  isEditMode: boolean;
  customers: Customer[];
  allTestDrives: TestDriveWithRelations[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  extraCarIds?: string[];
  editingTestDriveId?: string;
  testDriveId?: string;
}

export function TestDriveFormContent({
  form,
  activeTab,
  onTabChange,
  isEditMode,
  customers,
  allTestDrives,
  fixedCustomerId,
  fixedCarId,
  extraCarIds,
  editingTestDriveId,
  testDriveId,
}: TestDriveFormContentProps) {
  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
      <div className="flex items-start justify-between mb-2 overflow-x-auto pt-1 pb-2 -mt-1 scrollbar-primary">
        {TEST_DRIVE_FORM_STEPS.map((step, idx) => {
          const stepIdx = TEST_DRIVE_FORM_TABS.indexOf(step.value);
          const currentIdx = TEST_DRIVE_FORM_TABS.indexOf(activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;

          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
                className="flex flex-col items-center gap-1.5 min-w-[64px]"
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                    isCompleted && 'bg-primary text-primary-foreground',
                    isActive &&
                      'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                    !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                <p
                  className={cn(
                    'text-xs transition-colors text-center',
                    isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
                  )}
                >
                  {step.label}
                  {step.sublabel && (
                    <>
                      <br />
                      <span className="text-[10px]">{step.sublabel}</span>
                    </>
                  )}
                </p>
              </button>
              {idx < TEST_DRIVE_FORM_STEPS.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-px mt-4 mx-3 min-w-[24px] transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      <TabsContent value="details" className="space-y-5 mt-4">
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
      </TabsContent>

      <TabsContent value="notes" className="space-y-5 mt-4">
        <TestDriveNotesSection form={form} testDriveId={testDriveId} isEditMode={isEditMode} />
      </TabsContent>
    </Tabs>
  );
}
