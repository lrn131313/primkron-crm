import { createContext, type ReactNode, useContext } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import {
  type CustomerFormData,
  type DuplicateMatch,
  type TabValue,
} from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';
import type { FieldDuplicateWarning } from '@/hooks/useDuplicateFieldCheck';

type CnpStatus = 'idle' | 'valid' | 'invalid';
type CuiCheckStatus = 'idle' | 'loading' | 'valid' | 'invalid';
type CuiPhase = 'cui' | 'form';
type DuplicateResolution = 'continue' | 'cancel' | string;

/**
 * Everything Shell + Content need to render. The page (or dialog host)
 * composes its own `useCustomerForm` plus page-level state and passes a
 * flat value down through this provider. Shell + Content pull handles
 * via `useCustomerFormContext()` instead of taking 20+ props each.
 */
export interface CustomerFormContextValue {
  // ── Form + tabs ──
  form: UseFormReturn<CustomerFormData>;
  activeTab: TabValue;
  setActiveTab: (tab: TabValue) => void;
  handleTabChange: (tab: string) => Promise<void>;
  handleContinue: () => Promise<void>;
  handleBack: () => void;

  // ── County popover ──
  countyOpen: boolean;
  setCountyOpen: (open: boolean) => void;

  // ── CNP validation (field-local state, still plumbed through hook) ──
  cnpStatus: CnpStatus;
  setCnpStatus: (s: CnpStatus) => void;
  cnpError: string;
  setCnpError: (e: string) => void;
  repCnpStatus: CnpStatus;
  setRepCnpStatus: (s: CnpStatus) => void;
  repCnpError: string;
  setRepCnpError: (e: string) => void;

  // ── CUI lookup (ADD PJ only; dialog/edit supply stub values) ──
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

  // ── Submit ──
  handleFormSubmit: (data: CustomerFormData) => Promise<void>;
  isSubmitting: boolean;

  // ── Customer / contact sync ──
  customer: Customer | null;
  syncContactFromRepresentative: (force?: boolean) => void;

  // ── Type pre-step (ADD only; dialog/edit supply stub values) ──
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

const CustomerFormContext = createContext<CustomerFormContextValue | null>(null);

export function CustomerFormProvider({
  value,
  children,
}: {
  value: CustomerFormContextValue;
  children: ReactNode;
}) {
  return <CustomerFormContext.Provider value={value}>{children}</CustomerFormContext.Provider>;
}

export function useCustomerFormContext(): CustomerFormContextValue {
  const ctx = useContext(CustomerFormContext);
  if (!ctx) {
    throw new Error('useCustomerFormContext must be used inside <CustomerFormProvider>');
  }
  return ctx;
}
