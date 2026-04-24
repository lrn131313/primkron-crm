import { Loader2 } from 'lucide-react';

import { TestDriveFormContent } from '@/components/test-drives/TestDriveFormContent';
import { TestDriveFormShell } from '@/components/test-drives/TestDriveFormShell';
import { Form } from '@/components/ui/form';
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
    <Form {...hook.form}>
      <TestDriveFormShell
        testDrive={hook.testDrive}
        isEditMode={hook.isEditMode}
        isSubmitting={hook.isSubmitting}
        onClose={hook.handleCloseAttempt}
        onSubmit={() => hook.form.handleSubmit(hook.onSubmit)()}
        showCloseConfirm={hook.showCloseConfirm}
        setShowCloseConfirm={hook.setShowCloseConfirm}
        onConfirmClose={hook.confirmClose}
      >
        <TestDriveFormContent
          form={hook.form}
          isEditMode={hook.isEditMode}
          allTestDrives={hook.allTestDrives}
          fixedCustomerId={hook.fixedCustomerId}
          fixedCarId={hook.fixedCarId}
          editingTestDriveId={hook.testDriveId}
        />
      </TestDriveFormShell>
    </Form>
  );
};

export default TestDriveFormPage;
