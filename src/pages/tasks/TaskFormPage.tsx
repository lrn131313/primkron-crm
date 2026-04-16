import { Loader2 } from 'lucide-react';
import { ErrorCard } from '@/components/ui/error-card';
import { Form } from '@/components/ui/form';
import { TaskFormContent } from '@/features/task-form/components/TaskFormContent';
import { TaskFormErrorBoundary } from '@/features/task-form/components/TaskFormErrorBoundary';
import { TaskFormShell } from '@/features/task-form/components/TaskFormShell';
import { useTaskForm } from '@/hooks/useTaskForm';

const TaskFormPage = () => {
  const {
    activeTab,
    confirmClose,
    form,
    handleCloseAttempt,
    handleFormSubmit,
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    isEditMode,
    isSubmitting,
    isTaskLoading,
    showCloseConfirm,
    setShowCloseConfirm,
    task,
    taskError,
  } = useTaskForm();

  if (isEditMode && isTaskLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isEditMode && taskError) {
    return (
      <ErrorCard
        message="Task-ul nu a putut fi încărcat."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <TaskFormErrorBoundary>
      <Form {...form}>
        <TaskFormShell
          task={task ? { title: task.title } : null}
          activeTab={activeTab}
          isEditMode={isEditMode}
          isSubmitting={isSubmitting}
          onClose={handleCloseAttempt}
          onContinue={goToNextTab}
          onBack={goToPrevTab}
          onSubmit={handleFormSubmit}
          showCloseConfirm={showCloseConfirm}
          setShowCloseConfirm={setShowCloseConfirm}
          onConfirmClose={confirmClose}
        >
          <TaskFormContent
            form={form}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            alwaysIncludeCarId={task?.related_car_id || null}
          />
        </TaskFormShell>
      </Form>
    </TaskFormErrorBoundary>
  );
};

export default TaskFormPage;
