import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import {
  CACHE_KEY_CURRENCY,
  CACHE_KEY_RATE,
  type CachedRate,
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

  // Din memorie se ia doar cursul luat AZI. Unul de ieri nu se mai arată deloc:
  // fără curs, ecranele scriu „—", iar golul se vede. Vezi `isCacheValid`.
  const [exchangeRate, setExchangeRate] = useState<number>(() => {
    const cached = getCachedRate();
    return isCacheValid(cached) ? cached.rate : 0;
  });

  const [isLoadingRate, setIsLoadingRate] = useState(false);
  const [rateLastUpdated, setRateLastUpdated] = useState<Date | null>(() => {
    const cached = getCachedRate();
    return isCacheValid(cached) ? new Date(cached.timestamp) : null;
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
    const areCursDeAzi = isCacheValid(cached);
    // Show cached value immediately (no blank flash) — dar numai cel de azi.
    if (areCursDeAzi) {
      setExchangeRate(cached.rate);
      setRateLastUpdated(new Date(cached.timestamp));
    }

    const fetchRate = async () => {
      // Only show loading spinner if we have no cached value at all
      if (!areCursDeAzi) setIsLoadingRate(true);
      try {
        const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL || 'https://rlimecnytanppzmgbtlp.supabase.co'}/functions/v1/fetch-bnr-rate`,
          { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
        );
        const data = res.ok ? await res.json() : null;
        if (!data?.rate) throw new Error('Failed to fetch rate');

        // Cursul de rezervă se REFUZĂ, exact ca la documente (`useBnrRate`).
        //
        // Când BNR nu răspunde, funcția edge întoarce 4,97 scris de mână, cu
        // `source: 'fallback'`. Aici se scria `source: 'bnr'` fix, deci cifra
        // inventată intra în memorie ca oficială și comutatorul o arăta ca pe
        // un curs adevărat, cu link spre cursbnr.ro lângă ea. Nimic nu spunea
        // că e presupusă — iar de aici pleacă în facturi.
        //
        // Fără curs, `toRon` întoarce `null` și ecranele scriu „—". Un gol se
        // vede; un curs greșit cu 2% arată exact ca unul bun.
        if (data.source !== 'bnr') throw new Error('BNR a întors curs de rezervă');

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
        // Se păstrează cursul de AZI, dacă era deja în memorie. Dacă nu era,
        // aplicația rămâne fără curs și scrie „—" — nu inventează unul vechi.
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
 * Formatare cu moneda aleasă din comutator, convertind la cursul BNR curent.
 *
 * `sourceCurrency` este OBLIGATORIU și e al DOILEA argument, nu al treilea.
 * Până pe 2026-07-27 era `= 'RON'` implicit, iar consecința nu era o etichetă
 * greșită, ci o CIFRĂ greșită: o sumă în euro trecea prin ramura „RON → EUR" și
 * se împărțea la curs. Dovedit pe date reale — o vânzare de 17.250 € s-a afișat
 * „3.295 EUR" (17.250 ÷ 5,2348).
 *
 * Ordinea argumentelor s-a schimbat intenționat, ca fiecare formă veche de apel
 * să nu compileze: `fmt(x)` cere un argument lipsă, `fmt(x, 2)` dă `number` unde
 * se așteaptă `'RON' | 'EUR'`. Nicio chemare nu poate rămâne nemarcată în tăcere.
 *
 * Utilizare: `const fmt = useCurrencyFormat();` → `fmt(car.list_price, 'EUR')`
 *
 * Al treilea argument acceptă fie numărul de zecimale (forma scurtă, folosită
 * peste tot), fie un obiect, pentru cazurile rare care vor „—" la zero:
 * `fmt(car.cost_transport, 'RON', { zeroCaLiniuta: true })`.
 */
export function useCurrencyFormat() {
  const { currency, exchangeRate } = useCurrency();
  return (
    value: number | null | undefined,
    /** Moneda în care este STOCATĂ valoarea. Obligatoriu — vezi comentariul de mai sus. */
    sourceCurrency: 'RON' | 'EUR',
    zecimaleSauOptiuni?: number | { decimals?: number; zeroCaLiniuta?: boolean }
  ) => {
    const optiuni =
      typeof zecimaleSauOptiuni === 'number'
        ? { decimals: zecimaleSauOptiuni }
        : (zecimaleSauOptiuni ?? {});
    return formatPrice(value, { sourceCurrency, currency, exchangeRate, ...optiuni });
  };
}
