import { useCallback, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { DuplicateMatch } from '@/hooks/useCustomerForm';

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
        if (!profile?.dealership_id) return;

        setChecking((prev) => ({ ...prev, [field]: true }));

        try {
          const params: Record<string, unknown> = {
            p_dealership_id: profile.dealership_id,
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

          // Set only the field being checked
          const paramMap: Record<DuplicateCheckField, string> = {
            phone: 'p_phone',
            email: 'p_email',
            cnp: 'p_cnp',
            cui: 'p_cui',
          };
          params[paramMap[field]] = trimmed;

          const { data, error } = await supabase.rpc('find_duplicate_customers' as string, params);

          if (error) {
            console.error(`Duplicate field check failed for ${field}:`, error);
            return;
          }

          const matches = (data as DuplicateMatch[]) || [];
          setWarnings((prev) => ({
            ...prev,
            [field]: matches.length > 0 ? { field, matches } : null,
          }));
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
