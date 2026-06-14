/**
 * Format a price value for display, with optional currency conversion.
 * The source currency of the stored value defaults to 'RON' for backward compatibility.
 * Cars are stored in EUR — pass sourceCurrency: 'EUR' for correct display under both toggle states.
 */
export function formatPrice(
  value: number | null | undefined,
  options?: {
    sourceCurrency?: 'RON' | 'EUR';
    currency?: 'RON' | 'EUR';
    exchangeRate?: number;
    decimals?: number;
    showSymbol?: boolean;
  }
): string {
  if (value == null || value === 0) return '—';

  const {
    sourceCurrency = 'RON',
    currency = 'RON',
    exchangeRate,
    decimals = 0,
    showSymbol = true,
  } = options || {};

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
