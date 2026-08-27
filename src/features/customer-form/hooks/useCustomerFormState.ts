import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { customerToFormValues, EMPTY_FORM_VALUES } from '@/features/customer-form/mappers';
import {
  type CustomerFormData,
  customerFormSchema,
  getSavedCustomerType,
} from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';

interface UseCustomerFormStateParams {
  customer: Customer | null;
  defaultType?: 'individual' | 'business';
  isEditMode?: boolean;
  onClose: () => void;
  /**
   * Callback fired after the form is (re)populated — either from a
   * customer object (EDIT) or from EMPTY_FORM_VALUES (ADD fallback).
   * The orchestrator uses this to reset CNP/validation state that
   * currently lives alongside but outside the form.
   */
  onAfterReset?: () => void;
}

/**
 * Form-state hook: owns the RHF instance, the EDIT-reset effect, the
 * sync-contact-from-representative helper, browser back/refresh
 * protection, and the close-confirmation dialog. This is the "data"
 * portion of useCustomerForm — no tabs, no CUI, no duplicates, no
 * submit logic.
 */
export function useCustomerFormState({
  customer,
  defaultType,
  isEditMode,
  onClose,
  onAfterReset,
}: UseCustomerFormStateParams) {
  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      ...EMPTY_FORM_VALUES,
      customer_type: defaultType || getSavedCustomerType(),
    },
  });

  // ── Populate form for EDIT (or reset to empty on ADD remount) ──
  useEffect(() => {
    if (customer) {
      form.reset(customerToFormValues(customer));
      onAfterReset?.();
    } else {
      // In edit mode, customer is null while loading — don't reset to empty
      if (isEditMode) return;
      form.reset({
        ...EMPTY_FORM_VALUES,
        customer_type: defaultType || getSavedCustomerType(),
      });
      onAfterReset?.();
    }
    /* `onAfterReset` lipsește din listă dinadins: e o funcție făcută din nou la
       fiecare desenare, iar pusă aici ar goli formularul continuu, în timp ce
       omul scrie în el. */
  }, [customer, form, defaultType]);

  // Sync contact person fields from representative/company when checkbox is active.
  // Called explicitly from onChange handlers — NOT from useEffect (avoids reset conflicts).
  // @param force — bypass checkbox check (used when checkbox itself is being toggled on)
  const syncContactFromRepresentative = useCallback(
    (force?: boolean) => {
      if (!force && !form.getValues('contact_same_as_representative')) return;
      form.setValue('first_name', form.getValues('representative_first_name') || '', {
        shouldDirty: true,
      });
      form.setValue('last_name', form.getValues('representative_last_name') || '', {
        shouldDirty: true,
      });
      form.setValue('contact_phone', form.getValues('phone') || '', { shouldDirty: true });
      form.setValue('contact_email', form.getValues('email') || '', { shouldDirty: true });
    },
    [form]
  );

  // Destructure `isDirty` during render so RHF's formState Proxy flags
  // it as subscribed. Without this read, RHF skips the deep-equality
  // computation of the dirty flag entirely (see react-hook-form #3673),
  // and any closure reading `form.formState.isDirty` would observe the
  // initial `false` regardless of user input.
  const { isDirty } = form.formState;

  // ── Browser back/refresh protection ──
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // ── Close confirmation ──
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && isDirty) {
      setShowCloseConfirm(true);
    } else if (!newOpen) {
      onClose();
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    form.reset();
    onClose();
  };

  return {
    form,
    syncContactFromRepresentative,
    showCloseConfirm,
    setShowCloseConfirm,
    handleOpenChange,
    confirmClose,
  };
}
