import { useCallback, useMemo, useRef, useState } from 'react';

import { useCuiLookup } from '@/features/customer-form/hooks/useCuiLookup';
import { useCustomerDuplicates } from '@/features/customer-form/hooks/useCustomerDuplicates';
import { useCustomerFormState } from '@/features/customer-form/hooks/useCustomerFormState';
import { useCustomerFormSubmit } from '@/features/customer-form/hooks/useCustomerFormSubmit';
import { useCustomerFormTabs } from '@/features/customer-form/hooks/useCustomerFormTabs';
import { useAuth } from '@/hooks/useAuth';
import { type Customer, type CustomerInsert } from '@/hooks/useCustomers';

interface UseCustomerFormParams {
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  onClose: () => void;
  defaultType?: 'individual' | 'business';
  defaultTab?: string;
  /** True for edit pages — customer may be null while loading but will arrive */
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
  /** Called when user selects an existing duplicate — context decides navigation strategy */
  onNavigateToDuplicate?: (customerId: string) => void;
}

export function useCustomerForm({
  customer,
  onSubmit,
  onClose,
  defaultType,
  defaultTab,
  isEditMode,
  onTabChangeExternal,
  onNavigateToDuplicate,
}: UseCustomerFormParams) {
  const { profile } = useAuth();

  // ── CNP validation state (field-local — will move into <CnpField> later) ──
  const [cnpStatus, setCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [cnpError, setCnpError] = useState('');
  const [repCnpStatus, setRepCnpStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [repCnpError, setRepCnpError] = useState('');

  // ── Type refs ──
  const savedCnpRef = useRef('');
  const savedCuiRef = useRef('');

  // ── Duplicate detection gate ──
  const {
    showDuplicateConfirm,
    setShowDuplicateConfirm,
    duplicateMatches,
    duplicateResolveRef,
    checkDuplicates,
  } = useCustomerDuplicates({
    dealershipId: profile?.dealership_id,
    excludeCustomerId: customer?.id ?? null,
  });

  const [countyOpen, setCountyOpen] = useState(false);

  // Reset CNP validation state whenever the form is (re)populated.
  const resetCnpState = useCallback(() => {
    setCnpStatus('idle');
    setCnpError('');
    setRepCnpStatus('idle');
    setRepCnpError('');
  }, []);

  // ── Form state, EDIT reset, close confirmation ──
  const {
    form,
    syncContactFromRepresentative,
    showCloseConfirm,
    setShowCloseConfirm,
    handleOpenChange,
    confirmClose,
  } = useCustomerFormState({
    customer,
    defaultType,
    isEditMode,
    onClose,
    onAfterReset: resetCnpState,
  });

  // ── CUI lookup (ANAF) ──
  const {
    cuiCheckStatus,
    setCuiCheckStatus,
    cuiPhase,
    setCuiPhase,
    cuiInput,
    setCuiInput,
    handleCheckCui,
  } = useCuiLookup({ form, isEditMode, defaultType, defaultTab });

  // ── Tab FSM ──
  const {
    activeTab,
    setActiveTab,
    validateContactTab,
    handleTabChange,
    handleContinue,
    handleBack,
  } = useCustomerFormTabs({
    form,
    customer,
    isEditMode,
    defaultTab,
    onTabChangeExternal,
  });

  // ── Submit pipeline ──
  const handleFormSubmit = useCustomerFormSubmit({
    customer,
    onSubmit,
    checkDuplicates,
    onNavigateToDuplicate,
  });

  // Memoize the return so downstream `<CustomerFormProvider value={...}>`
  // gets a stable identity — callers that also `useMemo` their contextValue
  // will only re-render consumers when an actual field flips.
  return useMemo(
    () => ({
      form,
      activeTab,
      setActiveTab,
      countyOpen,
      setCountyOpen,
      // CNP
      cnpStatus,
      setCnpStatus,
      cnpError,
      setCnpError,
      repCnpStatus,
      setRepCnpStatus,
      repCnpError,
      setRepCnpError,
      // CUI
      cuiCheckStatus,
      setCuiCheckStatus,
      cuiPhase,
      setCuiPhase,
      cuiInput,
      setCuiInput,
      handleCheckCui,
      // Type refs
      savedCnpRef,
      savedCuiRef,
      // Confirmation
      showCloseConfirm,
      setShowCloseConfirm,
      showDuplicateConfirm,
      setShowDuplicateConfirm,
      duplicateMatches,
      duplicateResolveRef,
      // Handlers
      handleTabChange,
      handleContinue,
      handleBack,
      handleOpenChange,
      confirmClose,
      handleFormSubmit,
      validateContactTab,
      syncContactFromRepresentative,
      // Auth
      profile,
      customer,
    }),
    [
      form,
      activeTab,
      countyOpen,
      cnpStatus,
      cnpError,
      repCnpStatus,
      repCnpError,
      cuiCheckStatus,
      cuiPhase,
      cuiInput,
      handleCheckCui,
      showCloseConfirm,
      showDuplicateConfirm,
      duplicateMatches,
      handleTabChange,
      handleContinue,
      handleBack,
      handleOpenChange,
      confirmClose,
      handleFormSubmit,
      validateContactTab,
      syncContactFromRepresentative,
      profile,
      customer,
    ]
  );
}
