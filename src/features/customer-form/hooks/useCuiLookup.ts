import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { CustomerFormData } from '@/features/customer-form/schema';
import { ROMANIAN_COUNTIES } from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { validateCuiFormat } from '@/lib/efactura/validateCui';

interface AnafLookupResponse {
  found?: boolean;
  company_name?: string;
  cui?: string;
  reg_commerce?: string;
  vat_payer?: boolean;
  address?: string;
  city?: string;
  county?: string;
  postal_code?: string;
  phone?: string;
  email?: string;
}

export type CuiCheckStatus = 'idle' | 'loading' | 'valid' | 'invalid';
export type CuiPhase = 'cui' | 'form';

interface UseCuiLookupParams {
  form: UseFormReturn<CustomerFormData>;
  isEditMode?: boolean;
  defaultType?: 'individual' | 'business';
  defaultTab?: string;
}

/**
 * Encapsulates the CUI lookup flow: the two-phase UX (enter CUI → form),
 * debounce state, and the edge-function call that hydrates the form from
 * ANAF. Owns its own local state; the orchestrator just mounts it and
 * re-exports the handles.
 */
export function useCuiLookup({ form, isEditMode, defaultType, defaultTab }: UseCuiLookupParams) {
  const queryClient = useQueryClient();
  const [cuiCheckStatus, setCuiCheckStatus] = useState<CuiCheckStatus>('idle');
  const [cuiPhase, setCuiPhase] = useState<CuiPhase>(() =>
    !isEditMode && defaultType === 'business' && !defaultTab ? 'cui' : 'form'
  );
  const [cuiInput, setCuiInput] = useState('');
  const lastCuiLookupRef = useRef<number>(0);

  const handleCheckCui = useCallback(async (): Promise<boolean> => {
    // Format-check first so a typo'd CUI doesn't burn the 3s cooldown.
    const cuiValue = (form.getValues('cui') || '').trim().toUpperCase().replace(/\s/g, '');
    if (!validateCuiFormat(cuiValue)) {
      setCuiCheckStatus('invalid');
      return false;
    }

    // 3-second soft debounce on valid attempts only — prevents users from
    // spamming the ANAF edge function. An invalid format returns above
    // without stamping, so the user can immediately retry after a typo fix.
    const now = Date.now();
    if (now - lastCuiLookupRef.current < 3000) {
      return false;
    }
    lastCuiLookupRef.current = now;

    // Write the normalized value back so the input shows what we're querying
    form.setValue('cui', cuiValue, { shouldDirty: true });
    setCuiCheckStatus('loading');
    try {
      // Route the ANAF lookup through TanStack Query. ANAF data rarely
      // changes during a session; a 5-minute staleTime lets the user
      // flip between customer type and back without paying the edge
      // function round-trip twice for the same CUI.
      const data = await queryClient.fetchQuery<AnafLookupResponse>({
        queryKey: ['cui-lookup', cuiValue],
        staleTime: 5 * 60 * 1000,
        queryFn: async () => {
          const { data, error } = await supabase.functions.invoke('lookup-cui', {
            body: { cui: cuiValue },
          });
          if (error) throw error;
          return (data ?? {}) as AnafLookupResponse;
        },
      });

      if (!data?.found) {
        setCuiCheckStatus('invalid');
        return false;
      }

      setCuiCheckStatus('valid');
      if (data.company_name)
        form.setValue('company_name', data.company_name, { shouldDirty: true });
      if (data.cui) form.setValue('cui', data.cui, { shouldDirty: true });
      if (data.reg_commerce)
        form.setValue('reg_commerce', data.reg_commerce, { shouldDirty: true });
      if (data.vat_payer !== undefined)
        form.setValue('vat_payer', data.vat_payer, { shouldDirty: true });
      if (data.address) form.setValue('street', data.address, { shouldDirty: true });
      if (data.city) form.setValue('city', data.city, { shouldDirty: true });
      if (data.county) {
        const matched = ROMANIAN_COUNTIES.find(
          (c) => c.toLowerCase() === data.county.toLowerCase()
        );
        if (matched) form.setValue('county', matched, { shouldDirty: true });
      }
      if (data.postal_code) form.setValue('postal_code', data.postal_code, { shouldDirty: true });
      if (data.phone && data.phone.length >= 10)
        form.setValue('phone', data.phone, { shouldDirty: true });
      if (data.email) form.setValue('email', data.email, { shouldDirty: true });
      return true;
    } catch {
      setCuiCheckStatus('invalid');
      return false;
    }
  }, [form]);

  return {
    cuiCheckStatus,
    setCuiCheckStatus,
    cuiPhase,
    setCuiPhase,
    cuiInput,
    setCuiInput,
    handleCheckCui,
  };
}
