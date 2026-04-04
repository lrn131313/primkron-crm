import { Loader2 } from 'lucide-react';

import { Form } from '@/components/ui/form';
import { TestDriveFormContent } from '@/components/test-drives/TestDriveFormContent';
import { TestDriveFormShell } from '@/components/test-drives/TestDriveFormShell';
import { useTestDriveForm } from '@/hooks/useTestDriveForm';

const TestDriveFormPage = () => {
  const hook = useTestDriveForm();

  if (hook.isEditMode && hook.isLoadingTestDrive) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Form {...hook.form}>
        <TestDriveFormShell
          testDrive={hook.testDrive}
          activeTab={hook.activeTab}
          isEditMode={hook.isEditMode}
          isSubmitting={hook.isSubmitting}
          onClose={hook.handleCloseAttempt}
          onContinue={hook.handleContinue}
          onBack={hook.handleBack}
          onSubmit={() => hook.form.handleSubmit(hook.onSubmit)()}
          showCloseConfirm={hook.showCloseConfirm}
          setShowCloseConfirm={hook.setShowCloseConfirm}
          onConfirmClose={hook.confirmClose}
        >
          <TestDriveFormContent
            form={hook.form}
            activeTab={hook.activeTab}
            onTabChange={hook.handleTabChange}
            isEditMode={hook.isEditMode}
            customers={hook.customers}
            allTestDrives={hook.allTestDrives}
            fixedCustomerId={hook.fixedCustomerId}
            fixedCarId={hook.fixedCarId}
            extraCarIds={
              hook.isEditMode && hook.testDrive?.car_id ? [hook.testDrive.car_id] : undefined
            }
            editingTestDriveId={hook.testDriveId}
            testDriveId={hook.testDriveId}
          />
        </TestDriveFormShell>
      </Form>
    </div>
  );
};

export default TestDriveFormPage;
