import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { DealFormValues, TabValue } from '@/features/deal-form/schema';
import type { PipelineDeal } from '@/hooks/usePipeline';
import type { TeamMember } from '@/hooks/useTeamMembers';

export interface DealFormInstanceValue {
  form: UseFormReturn<DealFormValues>;
  deal: PipelineDeal | null;
  isSubmitting: boolean;
  teamMembers: TeamMember[];
  submitForm: () => void;
}

export interface DealFormUiValue {
  activeTab: TabValue;
  handleTabChange: (tab: string) => void;
  goToNextTab: () => void;
  goToPrevTab: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
  defaultCustomerId?: string;
  defaultCarId?: string;
}

export type DealFormContextValue = DealFormInstanceValue & DealFormUiValue;

const DealFormInstanceContext = createContext<DealFormInstanceValue | null>(null);
const DealFormUiContext = createContext<DealFormUiValue | null>(null);

export function DealFormProvider({
  value,
  children,
}: {
  value: DealFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<DealFormInstanceValue>(
    () => ({
      form: value.form,
      deal: value.deal,
      isSubmitting: value.isSubmitting,
      teamMembers: value.teamMembers,
      submitForm: value.submitForm,
    }),
    [value.form, value.deal, value.isSubmitting, value.teamMembers, value.submitForm]
  );

  const uiValue = useMemo<DealFormUiValue>(
    () => ({
      activeTab: value.activeTab,
      handleTabChange: value.handleTabChange,
      goToNextTab: value.goToNextTab,
      goToPrevTab: value.goToPrevTab,
      showCloseConfirm: value.showCloseConfirm,
      setShowCloseConfirm: value.setShowCloseConfirm,
      handleCloseAttempt: value.handleCloseAttempt,
      confirmClose: value.confirmClose,
      defaultCustomerId: value.defaultCustomerId,
      defaultCarId: value.defaultCarId,
    }),
    [
      value.activeTab,
      value.handleTabChange,
      value.goToNextTab,
      value.goToPrevTab,
      value.showCloseConfirm,
      value.setShowCloseConfirm,
      value.handleCloseAttempt,
      value.confirmClose,
      value.defaultCustomerId,
      value.defaultCarId,
    ]
  );

  return (
    <DealFormInstanceContext.Provider value={instanceValue}>
      <DealFormUiContext.Provider value={uiValue}>{children}</DealFormUiContext.Provider>
    </DealFormInstanceContext.Provider>
  );
}

export function useDealFormInstance(): DealFormInstanceValue {
  const ctx = useContext(DealFormInstanceContext);
  if (!ctx) {
    throw new Error('useDealFormInstance must be used inside <DealFormProvider>');
  }
  return ctx;
}

export function useDealFormUi(): DealFormUiValue {
  const ctx = useContext(DealFormUiContext);
  if (!ctx) {
    throw new Error('useDealFormUi must be used inside <DealFormProvider>');
  }
  return ctx;
}
