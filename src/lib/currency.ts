/**
 * Formatează o sumă pentru afișare, convertind între monede la nevoie.
 *
 * `sourceCurrency` este OBLIGATORIU. Până pe 2026-07-27 avea implicitul `'RON'`
 * „pentru compatibilitate", iar asta a fost cauza unei familii întregi de bug-uri:
 * o valoare în euro afișată printr-un apel care uita argumentul era ÎMPĂRȚITĂ la
 * curs. Dovedit live — o vânzare de 17.250 € s-a afișat „3.295 EUR"
 * (17.250 ÷ 5,2348), iar restul de plată 18.500 € s-a afișat „3.534 EUR".
 *
 * Un implicit care produce un NUMĂR GREȘIT e mai rău decât un argument
 * obligatoriu: nu se vede nici la citirea codului, nici la typecheck, doar pe
 * ecran, de către cineva care nu are cum să știe. Făcându-l obligatoriu,
 * compilatorul enumeră exhaustiv fiecare loc care trebuie să se decidă — ceea ce
 * niciun grep nu poate garanta.
 */
export function formatPrice(
  value: number | null | undefined,
  options: {
    /** Moneda în care este STOCATĂ valoarea. Obligatoriu — vezi comentariul de mai sus. */
    sourceCurrency: 'RON' | 'EUR';
    currency?: 'RON' | 'EUR';
    exchangeRate?: number;
    decimals?: number;
    showSymbol?: boolean;
  }
): string {
  if (value == null || value === 0) return '—';

  const {
    sourceCurrency,
    currency = 'RON',
    exchangeRate,
    decimals = 0,
    showSymbol = true,
  } = options;

  let displayValue = value;
  if (sourceCurrency !== currency) {
    if (!exchangeRate || exchangeRate <= 0) return '—';
    displayValue =
      sourceCurrency === 'RON' && currency === 'EUR'
        ? value / exchangeRate // RON → EUR
        : value * exchangeRate; // EUR → RON
  }

  if (!showSymbol) {
    return new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(displayValue);
  }

  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(displayValue);
}

export const DEFAULT_EXCHANGE_RATE = 4.97;
export const CACHE_KEY_CURRENCY = 'crm-currency';
export const CACHE_KEY_RATE = 'crm-exchange-rate';
export const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface CachedRate {
  rate: number;
  timestamp: string;
  source: 'bnr' | 'fallback';
}

export function getCachedRate(): CachedRate | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY_RATE);
    if (!raw) return null;
    return JSON.parse(raw) as CachedRate;
  } catch {
    return null;
  }
}

export function isCacheValid(cached: CachedRate | null): boolean {
  if (!cached) return false;
  const age = Date.now() - new Date(cached.timestamp).getTime();
  return age < CACHE_TTL_MS;
}
