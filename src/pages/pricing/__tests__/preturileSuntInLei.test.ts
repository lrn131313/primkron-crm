import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SubscriptionPlanRow } from '@/hooks/useSubscriptionPlans';
import { pretulPlanului } from '../PricingPage';

/**
 * Pagina de planuri din aplicaţie scria preţurile în EURO.
 *
 * ## Ce se vedea
 *
 * „€49 / €79 / €99 + TVA / lună" — scris cu mâna în cod. Cardul dealerului era
 * debitat cu 257 / 414 / 519 LEI. Aceeaşi sumă, altă monedă pe hârtie.
 *
 * Site-ul fusese reparat pe 14 aug 2026, când ownerul a hotărât „preţul doar în
 * lei, operăm cu dealeri din România". Pagina din aplicaţie a rămas în urmă —
 * exact felul de despărţire tăcută pe care o face orice preţ scris de mână:
 * se schimbă într-un loc şi rămâne vechi în celălalt.
 *
 * ## Ce ţine proba
 *
 * Că preţul se ia din bază (`subscription_plans.price_ron`) şi că nimeni nu se
 * mai întoarce la o cifră scrisă de mână pe ecran.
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

describe('pretulPlanului', () => {
  it('ia preţul din bază, în lei', () => {
    expect(pretulPlanului('basic', PLANURI)).toBe(257);
    expect(pretulPlanului('premium', PLANURI)).toBe(414);
    expect(pretulPlanului('enterprise', PLANURI)).toBe(519);
  });

  it('zero pe bani înseamnă „nesetat", nu „gratis"', () => {
    expect(pretulPlanului('basic', [plan('basic', 0)])).toBeNull();
  });

  it('cât timp baza n-a răspuns, nu inventează un preţ', () => {
    expect(pretulPlanului('basic', undefined)).toBeNull();
    expect(pretulPlanului('plan-inexistent', PLANURI)).toBeNull();
  });
});

describe('ecranul de planuri nu mai vorbeşte în euro', () => {
  const sursa = readFileSync(join(process.cwd(), 'src/pages/pricing/PricingPage.tsx'), 'utf8');

  /* Se scot comentariile: ele POVESTESC preţul vechi în euro, iar paza n-are
     voie să se sperie de descrierea hoţului. Se verifică ce RULEAZĂ. */
  const cod = sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');

  it('preţul chiar vine din bază (altfel probele de mai jos sunt pe gol)', () => {
    expect(cod).toContain('useSubscriptionPlans');
    expect(cod).toContain('pretulPlanului');
  });

  it('🟥 niciun euro şi niciun preţ de plan scris de mână', () => {
    expect(cod).not.toMatch(/€/);
    expect(cod).not.toMatch(/monthlyPrice|extraSeatPriceEur/);
    // Cifrele vechi, ca să nu se întoarcă pe altă cale.
    expect(cod).not.toMatch(/\b(49|79|99)\b\s*(lei|RON|€)/);
  });

  it('locul de agent extra e în lei — singurul preţ rămas în cod, şi e cel bun', () => {
    expect(cod).toMatch(/PRET_LOC_EXTRA_LEI\s*=\s*26\b/);
    expect(cod).toContain('lei / utilizator extra');
  });
});
