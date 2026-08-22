import { describe, expect, it } from 'vitest';
import {
  abonamenteDeMutat,
  potPromovaCardul,
} from '../../supabase/functions/create-setup-intent/promovare';

/**
 * Cardul nou chiar devine cardul de pe care se iau banii.
 *
 * ## De ce stă aici, şi de ce a fost cât pe ce să dispară
 *
 * Probele astea locuiau în `src/lib/billing/__tests__/promovareCard.test.ts`,
 * lângă dialogul de card din aplicaţie. Pe 22 aug 2026 dialogul a fost şters
 * (cardul se schimbă acum în portalul Stripe), iar fişierul de probe a plecat
 * cu tot cu el — deşi 11 din cele 16 probe nu erau despre dialog deloc, ci
 * despre LOGICA DE PE SERVER.
 *
 * 🟥 Importul din `supabase/functions/...` e intenţionat şi e singurul lucru
 * care aduce fişierul acela sub verificarea de tipuri: funcţiile de margine
 * rulează în Deno şi NU intră în `npm run typecheck`. Fără linia asta, logica
 * de pe server n-ar fi păzită de nimic — nici de `tsc`, nici de teste.
 *
 * Funcţia `create-setup-intent` e încă publicată. Cât timp e publicată, e o uşă
 * — iar o uşă se probează, chiar dacă azi nu mai bate nimeni la ea.
 */

const CLIENT = 'cus_dealerul_nostru';

describe('potPromovaCardul', () => {
  it('acceptă o confirmare reușită, pe clientul dealerului', () => {
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: CLIENT, payment_method: 'pm_card_nou' },
      CLIENT
    );

    expect(verdict).toEqual({ fel: 'poate', paymentMethodId: 'pm_card_nou', customerId: CLIENT });
  });

  it('merge și când Stripe întoarce obiectele întregi, nu doar id-urile', () => {
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: { id: CLIENT }, payment_method: { id: 'pm_card_nou' } },
      CLIENT
    );

    expect(verdict).toEqual({ fel: 'poate', paymentMethodId: 'pm_card_nou', customerId: CLIENT });
  });

  it('🟥 REFUZĂ cardul altui dealer — asta e verificarea care contează', () => {
    /* Id-ul confirmării trece prin bara de adrese la întoarcerea de la bancă.
       Dacă serverul n-ar verifica al cui e clientul, cine îl citește de acolo
       ar putea muta cardul pe contul altuia — adică i-ar plăti abonamentul de
       pe cardul lui. */
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: 'cus_ALTCINEVA', payment_method: 'pm_card_nou' },
      CLIENT
    );

    expect(verdict.fel).toBe('nu-poate');
    expect(verdict).toMatchObject({ codHttp: 403 });
  });

  it('🟥 control negativ: o confirmare încă neterminată nu promovează nimic', () => {
    const verdict = potPromovaCardul(
      { status: 'requires_action', customer: CLIENT, payment_method: 'pm_card_nou' },
      CLIENT
    );

    expect(verdict.fel).toBe('nu-poate');
    expect(verdict).toMatchObject({ codHttp: 409 });
  });

  it('🟥 control negativ: confirmare fără card nu e o promovare validă', () => {
    const verdict = potPromovaCardul({ status: 'succeeded', customer: CLIENT }, CLIENT);

    expect(verdict.fel).toBe('nu-poate');
  });

  it('🟥 control negativ: dealer fără cont de plată — refuz, nu prăbușire', () => {
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: CLIENT, payment_method: 'pm_card_nou' },
      null
    );

    expect(verdict.fel).toBe('nu-poate');
    expect(verdict).toMatchObject({ codHttp: 400 });
  });

  it('🟥 control negativ: „lipsește la Stripe" ≠ „e al meu"', () => {
    expect(potPromovaCardul(null, CLIENT).fel).toBe('nu-poate');
    expect(potPromovaCardul(undefined, CLIENT).fel).toBe('nu-poate');
  });

  it('🟥 două goluri nu se anulează între ele', () => {
    // Client lipsă pe intenţie ŞI client lipsă pe dealer: `null === null` ar
    // trece verificarea de apartenenţă dacă ordinea ar fi greşită.
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: null, payment_method: 'pm_x' },
      null
    );

    expect(verdict.fel).toBe('nu-poate');
  });
});

describe('forma verdictului', () => {
  it('🟥 verdictul se poate DESPACHETA, nu doar citi', () => {
    /* Testul ăsta păzeşte o capcană de tipuri, nu o valoare. Proiectul are
       `strict: false`, iar cu el TypeScript refuză să deosebească variantele
       unei uniuni marcate cu `true`/`false`. Cu un marcaj `ok: boolean`, cele
       două linii de mai jos nici n-ar compila — deşi testul ar „trece", fiindcă
       Vitest nu verifică tipuri. Aşa că sunt scrise ca să CADĂ la `tsc` dacă
       cineva întoarce marcajul înapoi la da/nu. */
    const verdict = potPromovaCardul(
      { status: 'succeeded', customer: CLIENT, payment_method: 'pm_card_nou' },
      CLIENT
    );

    if (verdict.fel === 'poate') {
      const platesteCu: string = verdict.paymentMethodId;
      const peContul: string = verdict.customerId;
      expect(platesteCu).toBe('pm_card_nou');
      expect(peContul).toBe(CLIENT);
    } else {
      const motiv: string = verdict.motiv;
      throw new Error(`nu ar fi trebuit să refuze: ${motiv}`);
    }
  });
});

describe('abonamenteDeMutat', () => {
  it('mută cardul pe abonamentele care mai scot facturi', () => {
    const rezultat = abonamenteDeMutat([
      { id: 'sub_activ', status: 'active' },
      { id: 'sub_proba', status: 'trialing' },
      { id: 'sub_restant', status: 'past_due' },
    ]);

    expect(rezultat).toEqual(['sub_activ', 'sub_proba', 'sub_restant']);
  });

  it('🟥 control negativ: nu atinge abonamentele închise', () => {
    const rezultat = abonamenteDeMutat([
      { id: 'sub_anulat', status: 'canceled' },
      { id: 'sub_expirat', status: 'incomplete_expired' },
      { id: 'sub_fara_stare' },
    ]);

    expect(rezultat).toEqual([]);
  });
});
