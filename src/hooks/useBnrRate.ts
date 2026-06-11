import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface BnrRate {
  rate: number | null;
  date: string | null;
}

/** Raw response of the deployed `fetch-bnr-rate` edge fn (see its index.ts). */
interface FetchBnrRateResponse {
  rate: number;
  date: string;
  source: 'bnr' | 'fallback';
}

/**
 * Official BNR EUR→RON daily rate for legal documents. Reuses the deployed
 * `fetch-bnr-rate` fn but REJECTS its fallback rate (`source: 'fallback'`,
 * hardcoded 4.97) — a legal amount must come from the real BNR feed or stay
 * unresolved (manual edit in editor). Unavailability is a normal state, not
 * an error: the hook resolves to nulls instead of throwing.
 */
async function fetchBnrLegalRate(): Promise<BnrRate> {
  const { data, error } = await supabase.functions.invoke<FetchBnrRateResponse>('fetch-bnr-rate');
  if (error || data?.source !== 'bnr' || !Number.isFinite(data.rate)) {
    return { rate: null, date: null };
  }
  return { rate: data.rate, date: data.date ?? null };
}

export const useBnrRate = (enabled = true) =>
  useQuery({
    queryKey: ['bnr-rate-legal'],
    enabled,
    staleTime: 12 * 60 * 60 * 1000,
    queryFn: fetchBnrLegalRate,
  });
