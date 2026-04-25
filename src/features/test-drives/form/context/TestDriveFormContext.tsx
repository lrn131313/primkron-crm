import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { TestDriveFormTab, TestDrivePageFormValues } from '@/features/test-drives/form/schema';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';

/**
 * "Instance" context — holds the RHF form instance and immutable bits tied
 * to the form's lifecycle (edit flag, fixed IDs from query params, the id
 * currently being edited, submit handler). Sections that only touch the
 * form subscribe here.
 *
 * Page-only fields (`allTestDrives`, `handleFormSubmit`) are optional so
 * the same Provider can wrap dialog forms, which manage submission and
 * overlap checks at the dialog level.
 */
export interface TestDriveFormInstanceValue {
  form: UseFormReturn<TestDrivePageFormValues>;
  isEditMode: boolean;
  isSubmitting: boolean;
  editingTestDriveId?: string;
  fixedCustomerId?: string;
  fixedCarId?: string;
  allTestDrives?: TestDriveWithRelations[];
  handleFormSubmit?: (values: TestDrivePageFormValues) => Promise<void>;
}

/**
 * "UI" context — tabs + close-confirmation state. Kept separate from the
 * instance so a tab flip doesn't rerender every field controller. All
 * fields are optional so the dialog variant can skip them (dialogs manage
 * their own close-confirmation outside the Provider).
 */
export interface TestDriveFormUiValue {
  activeTab?: TestDriveFormTab;
  handleTabChange?: (tab: string) => void;
  showCloseConfirm?: boolean;
  setShowCloseConfirm?: (v: boolean) => void;
  confirmClose?: () => void;
  handleCloseAttempt?: () => void;
}

export type TestDriveFormContextValue = TestDriveFormInstanceValue & TestDriveFormUiValue;

const TestDriveFormInstanceContext = createContext<TestDriveFormInstanceValue | null>(null);
const TestDriveFormUiContext = createContext<TestDriveFormUiValue | null>(null);

export function TestDriveFormProvider({
  value,
  children,
}: {
  value: TestDriveFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<TestDriveFormInstanceValue>(
    () => ({
      form: value.form,
      isEditMode: value.isEditMode,
      isSubmitting: value.isSubmitting,
      editingTestDriveId: value.editingTestDriveId,
      fixedCustomerId: value.fixedCustomerId,
      fixedCarId: value.fixedCarId,
      allTestDrives: value.allTestDrives,
      handleFormSubmit: value.handleFormSubmit,
    }),
    [
      value.form,
      value.isEditMode,
      value.isSubmitting,
      value.editingTestDriveId,
      value.fixedCustomerId,
      value.fixedCarId,
      value.allTestDrives,
      value.handleFormSubmit,
    ]
  );

  const uiValue = useMemo<TestDriveFormUiValue>(
    () => ({
      activeTab: value.activeTab,
      handleTabChange: value.handleTabChange,
      showCloseConfirm: value.showCloseConfirm,
      setShowCloseConfirm: value.setShowCloseConfirm,
      confirmClose: value.confirmClose,
      handleCloseAttempt: value.handleCloseAttempt,
    }),
    [
      value.activeTab,
      value.handleTabChange,
      value.showCloseConfirm,
      value.setShowCloseConfirm,
      value.confirmClose,
      value.handleCloseAttempt,
    ]
  );

  return (
    <TestDriveFormInstanceContext.Provider value={instanceValue}>
      <TestDriveFormUiContext.Provider value={uiValue}>{children}</TestDriveFormUiContext.Provider>
    </TestDriveFormInstanceContext.Provider>
  );
}

export function useTestDriveFormInstance(): TestDriveFormInstanceValue {
  const ctx = useContext(TestDriveFormInstanceContext);
  if (!ctx) {
    throw new Error('useTestDriveFormInstance must be used inside <TestDriveFormProvider>');
  }
  return ctx;
}

export function useTestDriveFormUi(): TestDriveFormUiValue {
  const ctx = useContext(TestDriveFormUiContext);
  if (!ctx) {
    throw new Error('useTestDriveFormUi must be used inside <TestDriveFormProvider>');
  }
  return ctx;
}
