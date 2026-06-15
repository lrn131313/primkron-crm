import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import {
  CACHE_KEY_CURRENCY,
  CACHE_KEY_RATE,
  type CachedRate,
  DEFAULT_EXCHANGE_RATE,
  formatPrice,
  getCachedRate,
  isCacheValid,
} from '@/lib/currency';

interface CurrencyContextType {
  currency: 'RON' | 'EUR';
  exchangeRate: number;
  isLoadingRate: boolean;
  rateLastUpdated: Date | null;
  setCurrency: (currency: 'RON' | 'EUR') => void;
}

const CurrencyContext = createContext<CurrencyContextType | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<'RON' | 'EUR'>(() => {
    try {
      const stored = localStorage.getItem(CACHE_KEY_CURRENCY);
      return stored === 'EUR' ? 'EUR' : 'RON';
    } catch {
      return 'RON';
    }
  });

  const [exchangeRate, setExchangeRate] = useState<number>(() => {
    const cached = getCachedRate();
    return cached?.rate || 0;
  });

  const [isLoadingRate, setIsLoadingRate] = useState(false);
  const [rateLastUpdated, setRateLastUpdated] = useState<Date | null>(() => {
    const cached = getCachedRate();
    return cached ? new Date(cached.timestamp) : null;
  });

  const setCurrency = (newCurrency: 'RON' | 'EUR') => {
    setCurrencyState(newCurrency);
    try {
      localStorage.setItem(CACHE_KEY_CURRENCY, newCurrency);
    } catch {
      /* ignore */
    }
  };

  // Stale-while-revalidate: show cached rate instantly, always fetch fresh in background
  useEffect(() => {
    const cached = getCachedRate();
    // Show cached value immediately (no blank flash)
    if (cached?.rate) {
      setExchangeRate(cached.rate);
      setRateLastUpdated(new Date(cached.timestamp));
    }

    const fetchRate = async () => {
      // Only show loading spinner if we have no cached value at all
      if (!cached?.rate) setIsLoadingRate(true);
      try {
        const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL || 'https://rlimecnytanppzmgbtlp.supabase.co'}/functions/v1/fetch-bnr-rate`,
          { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
        );
        const data = res.ok ? await res.json() : null;
        if (!data?.rate) throw new Error('Failed to fetch rate');

        const newRate = Number(data.rate);
        if (Number.isNaN(newRate) || newRate <= 0) throw new Error('Invalid rate');

        setExchangeRate(newRate);
        const now = new Date();
        setRateLastUpdated(now);

        const cacheData: CachedRate = {
          rate: newRate,
          timestamp: now.toISOString(),
          source: 'bnr',
        };
        localStorage.setItem(CACHE_KEY_RATE, JSON.stringify(cacheData));
      } catch (err) {
        console.error('Failed to fetch BNR rate:', err);
        // Keep existing cached rate if fetch fails
      } finally {
        setIsLoadingRate(false);
      }
    };

    fetchRate();
  }, []);

  return (
    <CurrencyContext.Provider
      value={{ currency, exchangeRate, isLoadingRate, rateLastUpdated, setCurrency }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
}

/**
 * Convenience hook: returns a format function pre-configured with current currency + rate.
 * Usage: const fmt = useCurrencyFormat(); <span>{fmt(priceRon)}</span>
 */
export function useCurrencyFormat() {
  const { currency, exchangeRate } = useCurrency();
  return (
    value: number | null | undefined,
    decimals?: number,
    sourceCurrency: 'RON' | 'EUR' = 'RON'
  ) => {
    return formatPrice(value, { sourceCurrency, currency, exchangeRate, decimals });
  };
}
