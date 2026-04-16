import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useTaskFormState, useTaskFormSubmit, useTaskFormTabs } from '@/features/task-form/hooks';

export const TASK_FORM_TABS = ['detalii', 'legaturi', 'recurenta'] as const;
export type TaskFormTabValue = (typeof TASK_FORM_TABS)[number];

export const TASK_FORM_STEPS = [
  { value: 'detalii', label: 'Detalii', sublabel: 'și asignare' },
  { value: 'legaturi', label: 'Legături', sublabel: 'client și mașină' },
  { value: 'recurenta', label: 'Recurență', sublabel: 'opțional' },
] as const;

/**
 * Thin orchestrator that composes the three focused task-form hooks
 * (state, tabs, submit) and owns the close-confirmation dialog. The
 * public API is intentionally identical to the pre-split version —
 * `TaskFormPage` and the shell components consume this return object.
 */
export function useTaskForm() {
  const navigate = useNavigate();
  const state = useTaskFormState();
  const tabs = useTaskFormTabs();
  const { handleFormSubmit } = useTaskFormSubmit({
    form: state.form,
    id: state.id,
    isEditMode: state.isEditMode,
    setIsSubmitting: state.setIsSubmitting,
    setActiveTab: tabs.setActiveTab,
    syncTabToUrl: tabs.syncTabToUrl,
  });

  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const handleCloseAttempt = useCallback(() => {
    if (state.form.formState.isDirty) {
      setShowCloseConfirm(true);
      return;
    }
    navigate(state.isEditMode && state.id ? `/sarcini/${state.id}` : '/sarcini');
  }, [state.form.formState.isDirty, state.id, state.isEditMode, navigate]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    state.form.reset();
    navigate(state.isEditMode && state.id ? `/sarcini/${state.id}` : '/sarcini');
  }, [state.form, state.id, state.isEditMode, navigate]);

  return {
    activeTab: tabs.activeTab,
    confirmClose,
    form: state.form,
    handleCloseAttempt,
    handleFormSubmit,
    handleTabChange: tabs.handleTabChange,
    goToNextTab: tabs.goToNextTab,
    goToPrevTab: tabs.goToPrevTab,
    isEditMode: state.isEditMode,
    isSubmitting: state.isSubmitting,
    isTaskLoading: state.isTaskLoading,
    showCloseConfirm,
    setShowCloseConfirm,
    task: state.task,
    taskError: state.taskError,
  };
}
