/**
 * Format a RON value for display, optionally converting to EUR.
 * All values in the system are stored in RON.
 * EUR display is view-only using BNR exchange rate.
 */
export function formatPrice(
  ronValue: number | null | undefined,
  options?: {
    currency?: 'RON' | 'EUR';
    exchangeRate?: number;
    decimals?: number;
    showSymbol?: boolean;
  }
): string {
  if (ronValue == null || ronValue === 0) return '—';

  const { currency = 'RON', exchangeRate, decimals = 0, showSymbol = true } = options || {};

  let displayValue = ronValue;
  if (currency === 'EUR') {
    if (!exchangeRate || exchangeRate <= 0) return '—';
    displayValue = ronValue / exchangeRate;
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
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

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
