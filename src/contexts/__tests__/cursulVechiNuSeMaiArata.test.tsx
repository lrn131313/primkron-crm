import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_KEY_RATE, type CachedRate } from '@/lib/currency';
import { CurrencyProvider, useCurrency } from '../CurrencyContext';

/**
 * Ce se vede: în colțul de sus scrie „(1€ = 5,0821)", cu link spre cursbnr.ro.
 *
 * Dacă serverul de curs nu răspunde — e picat, dealerul e offline, BNR nu
 * publică — aplicația arăta mai departe ultima cifră știută, la fel de sigură pe
 * sine, indiferent de câtă vreme trecuse. Verificarea vechimii exista scrisă în
 * `currency.ts`, dar n-o chema nimeni.
 *
 * Proba de aici e un **control negativ**: se strică înadins serverul de curs și
 * se pune în memorie un curs de ieri. Dacă cifra veche apare pe ecran, alarma
 * n-a sunat.
 *
 * De ce contează: cursul ăsta transformă prețul în euro al mașinii în lei, pe
 * toate ecranele. Un gol („—") se vede și îl întrebi pe dealer. Un curs vechi cu
 * 2% arată exact ca unul bun și ajunge sub ochii clientului.
 */

function Sonda() {
  const { exchangeRate } = useCurrency();
  return <span data-testid="curs">{exchangeRate}</span>;
}

function pune(cached: CachedRate) {
  localStorage.setItem(CACHE_KEY_RATE, JSON.stringify(cached));
}

beforeEach(() => {
  localStorage.clear();
  // Serverul de curs e stricat înadins — singura sursă rămâne memoria.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('server de curs picat')))
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cursul vechi din memorie', () => {
  it('NU se mai arată când e de ieri și serverul nu răspunde', async () => {
    pune({
      rate: 5.0821,
      timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      source: 'bnr',
    });

    render(
      <CurrencyProvider>
        <Sonda />
      </CurrencyProvider>
    );

    // 0 = „nu am curs". De aici încolo, `toRon` întoarce null și ecranele scriu „—".
    await waitFor(() => {
      expect(screen.getByTestId('curs').textContent).toBe('0');
    });
  });

  it('se păstrează când e de azi și serverul nu răspunde', async () => {
    const acum = new Date();
    pune({
      rate: 5.0821,
      timestamp: new Date(
        acum.getFullYear(),
        acum.getMonth(),
        acum.getDate(),
        0,
        1,
        0
      ).toISOString(),
      source: 'bnr',
    });

    render(
      <CurrencyProvider>
        <Sonda />
      </CurrencyProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('curs').textContent).toBe('5.0821');
    });
  });
});
