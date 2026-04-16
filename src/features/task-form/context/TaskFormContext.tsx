import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { TaskFormTask } from '@/features/task-form/mappers';
import type { TaskFormValues } from '@/features/task-form/schema';
import type { TaskFormTabValue } from '@/hooks/useTaskForm';

/**
 * "Instance" context — holds the RHF form instance and immutable bits
 * tied to the form's lifecycle. These values change rarely (form ref
 * is stable across the form's life; task flips once on load; the
 * submit/loading flags flip a few times per save). Section/card
 * components that only touch form + task subscribe here so they don't
 * re-render when a tab, popover, or close-confirmation flips.
 */
export interface TaskFormInstanceValue {
  form: UseFormReturn<TaskFormValues>;
  task: TaskFormTask | null;
  isEditMode: boolean;
  isSubmitting: boolean;
  isTaskLoading: boolean;
  handleFormSubmit: () => void;
}

/**
 * "UI" context — holds high-frequency UI state: tabs and the close
 * confirmation dialog. Shell and tab-driving components subscribe here
 * without causing re-renders in the heavy section content.
 */
export interface TaskFormUiValue {
  activeTab: TaskFormTabValue;
  handleTabChange: (tab: string) => void;
  goToNextTab: () => void;
  goToPrevTab: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
}

const TaskFormInstanceContext = createContext<TaskFormInstanceValue | null>(null);
const TaskFormUiContext = createContext<TaskFormUiValue | null>(null);

export function TaskFormProvider({
  instance,
  ui,
  children,
}: {
  instance: TaskFormInstanceValue;
  ui: TaskFormUiValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo(() => instance, [instance]);
  const uiValue = useMemo(() => ui, [ui]);
  return (
    <TaskFormInstanceContext.Provider value={instanceValue}>
      <TaskFormUiContext.Provider value={uiValue}>{children}</TaskFormUiContext.Provider>
    </TaskFormInstanceContext.Provider>
  );
}

export function useTaskFormInstance(): TaskFormInstanceValue {
  const ctx = useContext(TaskFormInstanceContext);
  if (!ctx) throw new Error('useTaskFormInstance must be used inside <TaskFormProvider>');
  return ctx;
}

export function useTaskFormUi(): TaskFormUiValue {
  const ctx = useContext(TaskFormUiContext);
  if (!ctx) throw new Error('useTaskFormUi must be used inside <TaskFormProvider>');
  return ctx;
}
