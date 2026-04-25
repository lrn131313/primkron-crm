import { Loader2 } from 'lucide-react';
import { Form } from '@/components/ui/form';
import { TestDriveFormContent } from '@/features/test-drives/components/TestDriveFormContent';
import { TestDriveFormErrorBoundary } from '@/features/test-drives/components/TestDriveFormErrorBoundary';
import { TestDriveFormShell } from '@/features/test-drives/components/TestDriveFormShell';
import { TestDriveFormProvider } from '@/features/test-drives/form/context/TestDriveFormContext';
import { useTestDriveForm } from '@/features/test-drives/hooks/useTestDriveForm';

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
      <TestDriveFormProvider
        value={{
          form: hook.form,
          isEditMode: hook.isEditMode,
          isSubmitting: hook.isSubmitting,
          editingTestDriveId: hook.testDriveId,
          fixedCustomerId: hook.fixedCustomerId,
          fixedCarId: hook.fixedCarId,
          allTestDrives: hook.allTestDrives,
          handleFormSubmit: hook.onSubmit,
          activeTab: hook.activeTab,
          handleTabChange: hook.handleTabChange,
          showCloseConfirm: hook.showCloseConfirm,
          setShowCloseConfirm: hook.setShowCloseConfirm,
          confirmClose: hook.confirmClose,
          handleCloseAttempt: hook.handleCloseAttempt,
        }}
      >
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
          <TestDriveFormErrorBoundary>
            <TestDriveFormContent />
          </TestDriveFormErrorBoundary>
        </TestDriveFormShell>
      </TestDriveFormProvider>
    </Form>
  );
};

export default TestDriveFormPage;
