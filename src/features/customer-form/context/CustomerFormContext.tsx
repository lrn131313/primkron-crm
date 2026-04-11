import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import {
  type CustomerFormData,
  type DuplicateMatch,
  type TabValue,
} from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';
import type { FieldDuplicateWarning } from '@/hooks/useDuplicateFieldCheck';

type CuiCheckStatus = 'idle' | 'loading' | 'valid' | 'invalid';
type CuiPhase = 'cui' | 'form';
type DuplicateResolution = 'continue' | 'cancel' | string;

/**
 * "Instance" context — holds the RHF form instance and immutable bits
 * tied to the form's lifecycle. These values change rarely (form ref
 * is stable across the form's life; customer flips once on load;
 * isSubmitting flips a few times per save). Section/card components
 * that only touch form + customer subscribe here so they don't
 * re-render when a popover, tab, or CUI field flips.
 */
export interface CustomerFormInstanceValue {
  form: UseFormReturn<CustomerFormData>;
  customer: Customer | null;
  isSubmitting: boolean;
  syncContactFromRepresentative: (force?: boolean) => void;
  handleFormSubmit: (data: CustomerFormData) => Promise<void>;
}

/**
 * "UI" context — holds high-frequency UI state: tabs, popovers, CUI
 * lookup, close/duplicate dialogs, type-step flow, and duplicate-field
 * check results. Shell / Content / dialog-driving code subscribes
 * here. Section components that only need a county popover or a
 * duplicate-field warning mix this with the instance context.
 */
export interface CustomerFormUiValue {
  // ── Tabs ──
  activeTab: TabValue;
  setActiveTab: (tab: TabValue) => void;
  handleTabChange: (tab: string) => Promise<void>;
  handleContinue: () => Promise<void>;
  handleBack: () => void;

  // ── County popover ──
  countyOpen: boolean;
  setCountyOpen: (open: boolean) => void;

  // ── CUI lookup ──
  cuiPhase: CuiPhase;
  setCuiPhase: (p: CuiPhase) => void;
  cuiInput: string;
  setCuiInput: (v: string) => void;
  cuiCheckStatus: CuiCheckStatus;
  setCuiCheckStatus: (s: CuiCheckStatus) => void;
  onCuiLookup: () => void;
  onCuiManual: () => void;

  // ── Close + duplicate confirmation ──
  showCloseConfirm: boolean;
  setShowCloseConfirm: (v: boolean) => void;
  confirmClose: () => void;
  handleOpenChange: (open: boolean) => void;
  showDuplicateConfirm: boolean;
  setShowDuplicateConfirm: (v: boolean) => void;
  duplicateMatches: DuplicateMatch[];
  duplicateResolveRef: React.MutableRefObject<((r: DuplicateResolution) => void) | null>;
  onNavigateToDuplicate: (id: string) => void;

  // ── Type pre-step ──
  typeStep: 'select' | 'form';
  preStepChoice: 'individual' | 'business' | null;
  onTypeSelect: (type: 'individual' | 'business') => void;
  onRequestTypeChange: () => void;
  showTypeChangeConfirm: boolean;
  setShowTypeChangeConfirm: (v: boolean) => void;
  onConfirmTypeChange: () => void;

  // ── Duplicate field check (blur-time) ──
  onDuplicateFieldBlur: (field: 'phone' | 'email' | 'cnp' | 'cui', value: string) => void;
  duplicateFieldWarnings: Record<string, FieldDuplicateWarning | null>;
  duplicateFieldChecking: Record<string, boolean>;
}

/**
 * Composite value passed into {@link CustomerFormProvider}. Pages and
 * dialog hosts build this flat object and the provider splits it into
 * two memoized subsets internally so consumers only re-render for the
 * slice they subscribe to.
 */
export type CustomerFormContextValue = CustomerFormInstanceValue & CustomerFormUiValue;

const CustomerFormInstanceContext = createContext<CustomerFormInstanceValue | null>(null);
const CustomerFormUiContext = createContext<CustomerFormUiValue | null>(null);

export function CustomerFormProvider({
  value,
  children,
}: {
  value: CustomerFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<CustomerFormInstanceValue>(
    () => ({
      form: value.form,
      customer: value.customer,
      isSubmitting: value.isSubmitting,
      syncContactFromRepresentative: value.syncContactFromRepresentative,
      handleFormSubmit: value.handleFormSubmit,
    }),
    [
      value.form,
      value.customer,
      value.isSubmitting,
      value.syncContactFromRepresentative,
      value.handleFormSubmit,
    ]
  );

  const uiValue = useMemo<CustomerFormUiValue>(
    () => ({
      activeTab: value.activeTab,
      setActiveTab: value.setActiveTab,
      handleTabChange: value.handleTabChange,
      handleContinue: value.handleContinue,
      handleBack: value.handleBack,
      countyOpen: value.countyOpen,
      setCountyOpen: value.setCountyOpen,
      cuiPhase: value.cuiPhase,
      setCuiPhase: value.setCuiPhase,
      cuiInput: value.cuiInput,
      setCuiInput: value.setCuiInput,
      cuiCheckStatus: value.cuiCheckStatus,
      setCuiCheckStatus: value.setCuiCheckStatus,
      onCuiLookup: value.onCuiLookup,
      onCuiManual: value.onCuiManual,
      showCloseConfirm: value.showCloseConfirm,
      setShowCloseConfirm: value.setShowCloseConfirm,
      confirmClose: value.confirmClose,
      handleOpenChange: value.handleOpenChange,
      showDuplicateConfirm: value.showDuplicateConfirm,
      setShowDuplicateConfirm: value.setShowDuplicateConfirm,
      duplicateMatches: value.duplicateMatches,
      duplicateResolveRef: value.duplicateResolveRef,
      onNavigateToDuplicate: value.onNavigateToDuplicate,
      typeStep: value.typeStep,
      preStepChoice: value.preStepChoice,
      onTypeSelect: value.onTypeSelect,
      onRequestTypeChange: value.onRequestTypeChange,
      showTypeChangeConfirm: value.showTypeChangeConfirm,
      setShowTypeChangeConfirm: value.setShowTypeChangeConfirm,
      onConfirmTypeChange: value.onConfirmTypeChange,
      onDuplicateFieldBlur: value.onDuplicateFieldBlur,
      duplicateFieldWarnings: value.duplicateFieldWarnings,
      duplicateFieldChecking: value.duplicateFieldChecking,
    }),
    [
      value.activeTab,
      value.setActiveTab,
      value.handleTabChange,
      value.handleContinue,
      value.handleBack,
      value.countyOpen,
      value.setCountyOpen,
      value.cuiPhase,
      value.setCuiPhase,
      value.cuiInput,
      value.setCuiInput,
      value.cuiCheckStatus,
      value.setCuiCheckStatus,
      value.onCuiLookup,
      value.onCuiManual,
      value.showCloseConfirm,
      value.setShowCloseConfirm,
      value.confirmClose,
      value.handleOpenChange,
      value.showDuplicateConfirm,
      value.setShowDuplicateConfirm,
      value.duplicateMatches,
      value.duplicateResolveRef,
      value.onNavigateToDuplicate,
      value.typeStep,
      value.preStepChoice,
      value.onTypeSelect,
      value.onRequestTypeChange,
      value.showTypeChangeConfirm,
      value.setShowTypeChangeConfirm,
      value.onConfirmTypeChange,
      value.onDuplicateFieldBlur,
      value.duplicateFieldWarnings,
      value.duplicateFieldChecking,
    ]
  );

  return (
    <CustomerFormInstanceContext.Provider value={instanceValue}>
      <CustomerFormUiContext.Provider value={uiValue}>{children}</CustomerFormUiContext.Provider>
    </CustomerFormInstanceContext.Provider>
  );
}

export function useCustomerFormInstance(): CustomerFormInstanceValue {
  const ctx = useContext(CustomerFormInstanceContext);
  if (!ctx) {
    throw new Error('useCustomerFormInstance must be used inside <CustomerFormProvider>');
  }
  return ctx;
}

export function useCustomerFormUi(): CustomerFormUiValue {
  const ctx = useContext(CustomerFormUiContext);
  if (!ctx) {
    throw new Error('useCustomerFormUi must be used inside <CustomerFormProvider>');
  }
  return ctx;
}
