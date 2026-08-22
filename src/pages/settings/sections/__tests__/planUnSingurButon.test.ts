import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { seApropieCapatul } from '../PlanSection';

/**
 * „Plan & Facturare" = un card şi UN buton.
 *
 * Ownerul, 22 aug 2026: *„arătăm un card frumos cu planul, pentru design, şi un
 * buton «Gestionează abonamentul» şi asta a fost."*
 *
 * Proba asta ţine două lucruri:
 *
 * 1. **Cine vede drumul spre casa de marcat.** 4 din 6 firme din bază n-au
 *    dosar la Stripe — le-am dat noi acces din panou. Lor nu le arătăm butonul
 *    spre portal (ar da eroare), ci o explicaţie; iar drumul spre plata pe site
 *    se aprinde doar când li se apropie capătul. Ownerul: *„dacă expiră
 *    abonamentul poate plăti pe site."*
 * 2. **Că ecranul nu se întoarce.** Dialogul de card, fereastra de anulare şi
 *    butonul „Schimbă planul" au plecat fiindcă toate trei se fac în portal
 *    (sau, pentru plan, printr-un mail către noi). Dacă mâine se strecoară
 *    înapoi, pică aici.
 */

function abonament(peste: Partial<SubscriptionStatus>): SubscriptionStatus {
  return {
    state: 'active',
    planName: 'Gold',
    planCode: 'premium',
    expiresAt: '2026-12-01T00:00:00Z',
    daysRemaining: 100,
    isActive: true,
    seats: { kind: 'unlimited' },
    ...peste,
  };
}

describe('seApropieCapatul', () => {
  it('un abonament cu luni înainte NU trimite omul la casă', () => {
    expect(seApropieCapatul(abonament({ daysRemaining: 100 }))).toBe(false);
    expect(seApropieCapatul(abonament({ daysRemaining: 8 }))).toBe(false);
  });

  it('ultima săptămână îl trimite', () => {
    expect(seApropieCapatul(abonament({ daysRemaining: 7 }))).toBe(true);
    expect(seApropieCapatul(abonament({ daysRemaining: 1 }))).toBe(true);
    expect(seApropieCapatul(abonament({ daysRemaining: 0 }))).toBe(true);
  });

  it('stările în care uşa deja se închide îl trimit, oricâte zile ar scrie', () => {
    for (const state of ['expired', 'suspended', 'grace'] as const) {
      expect(seApropieCapatul(abonament({ state, daysRemaining: 999 }))).toBe(true);
    }
  });

  it('🟥 fără niciun rând de abonament, singurul drum e casa', () => {
    /* 🪞 Proba asta se uita în oglindă: se numea aşa, dar probează
       `seApropieCapatul(null)` — adică starea de ÎNCĂRCARE, nu „n-are
       abonament". Firma fără niciun rând vine de la `useSubscriptionStatus`
       ca `state: 'no_subscription'`, iar codul răspundea `false` pentru ea.
       Acum se probează starea adevărată. */
    expect(
      seApropieCapatul(
        abonament({ state: 'no_subscription', daysRemaining: null, expiresAt: null })
      )
    ).toBe(true);
  });

  it('cât timp nu ştim încă, nu afirmăm nimic', () => {
    // `sub` gol înseamnă „răspunsul n-a venit", nu „n-are abonament".
    expect(seApropieCapatul(null)).toBe(false);
    expect(seApropieCapatul(undefined)).toBe(false);
  });

  it('🟥 „nu ştiu câte zile" nu se citeşte ca „mai are timp"', () => {
    /* `daysRemaining` e `null` pentru administratorul Primkron şi pentru orice
       rând fără dată de sfârşit. `null <= 7` ar fi `true` în JavaScript (null
       se face 0), adică exact felul de răspuns pe care o întrebare fără răspuns
       nu are voie să-l dea. Aici se cere explicit „nu e null". */
    expect(seApropieCapatul(abonament({ daysRemaining: null, expiresAt: null }))).toBe(false);
  });
});

describe('ecranul nu mai are decât un buton', () => {
  const CALE = join(process.cwd(), 'src/pages/settings/sections/PlanSection.tsx');
  const sursa = readFileSync(CALE, 'utf8');

  /* Se scot comentariile: ele DESCRIU ce am scos, iar paza n-are voie să se
     sperie de descrierea hoţului. Se verifică ce RULEAZĂ. */
  const cod = sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');

  it('butonul unic şi drumul lui chiar există (altfel proba de mai jos e pe gol)', () => {
    expect(cod).toContain('Gestionează abonamentul');
    expect(cod).toContain('create-portal-session');
  });

  it('🟥 nu s-au întors dialogul de card, fereastra de anulare şi „Schimbă planul"', () => {
    for (const urma of [
      'PaymentMethodDialog',
      'promoveazaCardul',
      'intoarcere3ds',
      'AlertDialog',
      'Schimbă planul',
      'session_id',
    ]) {
      expect(cod).not.toContain(urma);
    }
  });

  it('🟥 fişierele scoase chiar au plecat de pe disc', () => {
    for (const cale of [
      'src/components/billing/PaymentMethodDialog.tsx',
      'src/lib/billing/promoveazaCardul.ts',
      'src/lib/billing/intoarcere3ds.ts',
    ]) {
      expect(existsSync(join(process.cwd(), cale))).toBe(false);
    }
  });

  it('vestitorul Stripe de pe server RĂMÂNE — el prinde cardul schimbat în portal', () => {
    // Dialogul din aplicaţie a plecat, dar cardul se schimbă acum în portalul
    // Stripe, iar de acolo tot `setup_intent.succeeded` vine. Fără funcţia asta,
    // cardul nou n-ar deveni niciodată cel implicit.
    expect(existsSync(join(process.cwd(), 'supabase/functions/stripe-webhook/index.ts'))).toBe(
      true
    );
  });
});
