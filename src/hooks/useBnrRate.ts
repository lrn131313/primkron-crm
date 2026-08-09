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

/**
 * Cursul BNR dintr-o zi ANUME — pentru încasări înregistrate cu întârziere.
 *
 * Cursul unei încasări se îngheață la data plății, nu la ziua în care dealerul
 * o introduce în aplicație. Oamenii tastează banii după două-trei zile; luat de
 * la tastare, s-ar îngheța alt număr — și fiind îngheţat, nu s-ar mai corecta.
 *
 * `date` din răspuns poate fi ANTERIOARĂ celei cerute: weekendul n-are curs
 * propriu, deci o încasare de sâmbătă primește cursul de vineri (art. 290 Cod
 * fiscal — „ultimul curs comunicat"). Se păstrează tocmai ca să se poată scrie
 * onest pe document „cursul BNR din 31 iul", nu „din 1 aug".
 *
 * Cursul de rezervă (4,97 scris de mână în funcția edge) e refuzat aici, ca la
 * `useBnrRate`: un curs inventat arată exact ca unul bun și ajunge pe o factură.
 */
async function fetchBnrRateLaData(dataPlatii: string): Promise<BnrRate> {
  // `supabase.functions.invoke` nu duce parametri de query, iar funcția citește
  // `?date=`. Deci se cere direct pe URL-ul funcției, cu aceleași anteturi.
  const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  const baza = import.meta.env.VITE_SUPABASE_URL || 'https://rlimecnytanppzmgbtlp.supabase.co';
  try {
    const raspuns = await fetch(
      `${baza}/functions/v1/fetch-bnr-rate?date=${encodeURIComponent(dataPlatii)}`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
    );
    if (!raspuns.ok) return { rate: null, date: null };
    const data = (await raspuns.json()) as Partial<FetchBnrRateResponse>;
    // Data întoarsă poate fi ANTERIOARĂ celei cerute (weekend) — se acceptă și
    // se păstrează ca atare. Ce nu se acceptă e cursul de rezervă.
    if (data.source !== 'bnr' || !Number.isFinite(data.rate) || !data.date) {
      return { rate: null, date: null };
    }
    return { rate: data.rate as number, date: data.date };
  } catch {
    // Lipsa cursului e o stare normală, nu o eroare: ecranul scrie „—" și
    // butonul de salvare rămâne blocat pentru încasările în euro.
    return { rate: null, date: null };
  }
}

export const useBnrRateLaData = (dataPlatii: string | null | undefined) =>
  useQuery({
    queryKey: ['bnr-rate-la-data', dataPlatii],
    enabled: !!dataPlatii,
    // Cursul unei zile trecute nu se mai schimbă niciodată.
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: () => fetchBnrRateLaData(dataPlatii as string),
  });
