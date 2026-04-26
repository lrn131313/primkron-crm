import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import type { DuplicateMatch } from '@/features/customer-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

/** Fields that trigger blur-time duplicate checking */
export type DuplicateCheckField = 'phone' | 'email' | 'cnp' | 'cui';

export interface FieldDuplicateWarning {
  field: DuplicateCheckField;
  matches: DuplicateMatch[];
}

interface UseDuplicateFieldCheckOptions {
  customerType: 'individual' | 'business';
  excludeId?: string | null;
}

const DEBOUNCE_MS = 600;

/** Minimum length to trigger a check (avoid noise on partial input) */
const MIN_LENGTHS: Record<DuplicateCheckField, number> = {
  phone: 7,
  email: 5,
  cnp: 13,
  cui: 4,
};

export function useDuplicateFieldCheck({ customerType, excludeId }: UseDuplicateFieldCheckOptions) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [warnings, setWarnings] = useState<Record<string, FieldDuplicateWarning | null>>({});
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const timerRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const checkField = useCallback(
    (field: DuplicateCheckField, value: string) => {
      // Clear previous timer for this field
      if (timerRefs.current[field]) {
        clearTimeout(timerRefs.current[field]);
      }

      const trimmed = value?.trim() || '';

      // Clear warning if value is too short
      if (trimmed.length < MIN_LENGTHS[field]) {
        setWarnings((prev) => ({ ...prev, [field]: null }));
        return;
      }

      // Debounce the check
      timerRefs.current[field] = setTimeout(async () => {
        const dealershipId = profile?.dealership_id;
        if (!dealershipId) return;

        setChecking((prev) => ({ ...prev, [field]: true }));

        try {
          // Route the lookup through TanStack Query: deduplicates
          // concurrent calls for the same (field, value) tuple and
          // caches the result briefly so the user swapping focus back
          // and forth doesn't re-hit the RPC.
          const matches = await queryClient.fetchQuery<DuplicateMatch[]>({
            queryKey: [
              'duplicate-field-check',
              dealershipId,
              customerType,
              excludeId ?? null,
              field,
              trimmed,
            ],
            staleTime: 60_000,
            queryFn: async () => {
              const params: Record<string, unknown> = {
                p_dealership_id: dealershipId,
                p_customer_type: customerType,
                p_first_name: null,
                p_last_name: null,
                p_company_name: null,
                p_email: null,
                p_phone: null,
                p_cnp: null,
                p_cui: null,
                p_representative_cnp: null,
                p_exclude_id: excludeId || null,
              };
              const paramMap: Record<DuplicateCheckField, string> = {
                phone: 'p_phone',
                email: 'p_email',
                cnp: 'p_cnp',
                cui: 'p_cui',
              };
              params[paramMap[field]] = trimmed;

              const { data, error } = await supabase.rpc(
                'find_duplicate_customers',
                params as Parameters<typeof supabase.rpc<'find_duplicate_customers'>>[1]
              );
              if (error) throw error;
              return (data as unknown as DuplicateMatch[]) || [];
            },
          });

          setWarnings((prev) => ({
            ...prev,
            [field]: matches.length > 0 ? { field, matches } : null,
          }));
        } catch (err) {
          console.error(`Duplicate field check failed for ${field}:`, err);
        } finally {
          setChecking((prev) => ({ ...prev, [field]: false }));
        }
      }, DEBOUNCE_MS);
    },
    [profile?.dealership_id, customerType, excludeId]
  );

  /** Clear all warnings (e.g., on form reset) */
  const clearWarnings = useCallback(() => {
    setWarnings({});
    for (const timer of Object.values(timerRefs.current)) {
      clearTimeout(timer);
    }
  }, []);

  return { warnings, checking, checkField, clearWarnings };
}
