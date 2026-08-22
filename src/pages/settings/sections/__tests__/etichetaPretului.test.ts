import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SubscriptionPlanRow } from '@/hooks/useSubscriptionPlans';
import { etichetaPretului } from '../PlanSection';

/**
 * Prețul de pe ecranul „Plan & Facturare" e despre BANII dealerului.
 *
 * Până pe 22 aug 2026 scria „€99 + TVA / lună" — scris cu mâna în cod — în timp
 * ce omul era taxat 519 lei. Proba asta ține două lucruri: că eticheta se ia din
 * bază, și că nu se mai întoarce nimeni la un preț scris de mână.
 */

function plan(cod: string, lei: number): SubscriptionPlanRow {
  return {
    id: `id-${cod}`,
    code: cod,
    name: cod,
    features: [],
    priceRon: lei,
    priceEur: 0,
    billingInterval: 'monthly',
  };
}

const PLANURI = [plan('basic', 257), plan('premium', 414), plan('enterprise', 519)];

describe('etichetaPretului', () => {
  it('scrie prețul în LEI, luat din bază', () => {
    expect(etichetaPretului('enterprise', PLANURI)).toBe('519 lei + TVA / lună');
    expect(etichetaPretului('premium', PLANURI)).toBe('414 lei + TVA / lună');
    expect(etichetaPretului('basic', PLANURI)).toBe('257 lei + TVA / lună');
  });

  it('nu scrie NICIODATĂ euro', () => {
    for (const p of PLANURI) {
      expect(etichetaPretului(p.code, PLANURI)).not.toMatch(/€|EUR/);
    }
  });

  it('zero pe bani înseamnă „nesetat", nu „gratis"', () => {
    expect(etichetaPretului('basic', [plan('basic', 0)])).toBe('—');
  });

  it('un plan pe care baza nu-l cunoaște nu inventează un preț', () => {
    expect(etichetaPretului('plan-inexistent', PLANURI)).toBe('—');
    expect(etichetaPretului('basic', undefined)).toBe('—');
    expect(etichetaPretului(null, PLANURI)).toBe('—');
  });

  it('administratorul Primkron n-are preț, are acces', () => {
    expect(etichetaPretului('saas_admin', PLANURI)).toBe('Acces administrativ');
  });

  it('🟥 ecranul nu mai are niciun preţ scris de mână', () => {
    const sursa = readFileSync(
      join(process.cwd(), 'src/pages/settings/sections/PlanSection.tsx'),
      'utf8'
    );
    // Se scot comentariile: ele DESCRIU preţul vechi, iar paza n-are voie să se
    // sperie de descrierea hoţului.
    const cod = sursa
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l) => l.replace(/\/\/.*$/, ''))
      .join('\n');
    expect(cod).not.toMatch(/€\s*\d/);
    expect(cod).not.toMatch(/\d+\s*(lei|RON)\s*\+\s*TVA/);
  });
});
