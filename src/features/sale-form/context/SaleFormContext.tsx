import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { SaleFormTab, SaleFormValues } from '@/features/sale-form/schema';
import type { SaleWithRelations } from '@/hooks/useSales';
import type { TeamMember } from '@/hooks/useTeamMembers';

export interface SaleFormInstanceValue {
  form: UseFormReturn<SaleFormValues>;
  sale: SaleWithRelations | null;
  teamMembers: TeamMember[];
  fixedCustomerId?: string;
  fixedCarId?: string;
  disableAgentSelect: boolean;
  isSubmitting: boolean;
  handleSubmit: () => Promise<void>;
}

export interface SaleFormUiValue {
  activeTab: SaleFormTab;
  setActiveTab: (tab: SaleFormTab) => void;
  handleTabChange: (tab: SaleFormTab) => void;
  handleContinue: () => Promise<void>;
  handleBack: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  handleOpenChange: (open: boolean) => void;
  confirmClose: () => void;
}

export type SaleFormContextValue = SaleFormInstanceValue & SaleFormUiValue;

const SaleFormInstanceContext = createContext<SaleFormInstanceValue | null>(null);
const SaleFormUiContext = createContext<SaleFormUiValue | null>(null);

export function SaleFormProvider({
  value,
  children,
}: {
  value: SaleFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<SaleFormInstanceValue>(
    () => ({
      form: value.form,
      sale: value.sale,
      teamMembers: value.teamMembers,
      fixedCustomerId: value.fixedCustomerId,
      fixedCarId: value.fixedCarId,
      disableAgentSelect: value.disableAgentSelect,
      isSubmitting: value.isSubmitting,
      handleSubmit: value.handleSubmit,
    }),
    [
      value.form,
      value.sale,
      value.teamMembers,
      value.fixedCustomerId,
      value.fixedCarId,
      value.disableAgentSelect,
      value.isSubmitting,
      value.handleSubmit,
    ]
  );

  const uiValue = useMemo<SaleFormUiValue>(
    () => ({
      activeTab: value.activeTab,
      setActiveTab: value.setActiveTab,
      handleTabChange: value.handleTabChange,
      handleContinue: value.handleContinue,
      handleBack: value.handleBack,
      showCloseConfirm: value.showCloseConfirm,
      setShowCloseConfirm: value.setShowCloseConfirm,
      handleOpenChange: value.handleOpenChange,
      confirmClose: value.confirmClose,
    }),
    [
      value.activeTab,
      value.setActiveTab,
      value.handleTabChange,
      value.handleContinue,
      value.handleBack,
      value.showCloseConfirm,
      value.setShowCloseConfirm,
      value.handleOpenChange,
      value.confirmClose,
    ]
  );

  return (
    <SaleFormInstanceContext.Provider value={instanceValue}>
      <SaleFormUiContext.Provider value={uiValue}>{children}</SaleFormUiContext.Provider>
    </SaleFormInstanceContext.Provider>
  );
}

export function useSaleFormInstance(): SaleFormInstanceValue {
  const ctx = useContext(SaleFormInstanceContext);
  if (!ctx) {
    throw new Error('useSaleFormInstance must be used inside <SaleFormProvider>');
  }
  return ctx;
}

export function useSaleFormUi(): SaleFormUiValue {
  const ctx = useContext(SaleFormUiContext);
  if (!ctx) {
    throw new Error('useSaleFormUi must be used inside <SaleFormProvider>');
  }
  return ctx;
}
