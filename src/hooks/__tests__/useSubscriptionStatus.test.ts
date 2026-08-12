import { describe, expect, it } from 'vitest';

import { ACTIVE_STATES, deriveState } from '@/hooks/useSubscriptionStatus';

/**
 * Poarta CRM-ului: cine intră şi cine nu.
 *
 * ## De ce există fişierul ăsta
 *
 * `deriveState` hotărăşte dacă un dealer poate deschide aplicaţia. Până pe 12
 * aug 2026 n-avea NICIUN test: testul lui `ProtectedRoute` pune o păpuşă în
 * locul cârligului, deci tabelul de mai jos putea fi schimbat de oricine fără
 * ca ceva să ţipe. Cea mai importantă gardă din produs era şi cea mai puţin
 * păzită.
 *
 * ## Ce probează
 *
 * Poarta nu se uită doar la starea abonamentului, ci şi la CEAS: după ce se
 * termină perioada plătită mai sunt 7 zile de graţie. Un dealer al cărui card
 * a picat vineri seara trebuie să poată lucra luni dimineaţă.
 */

const ZI = 24 * 60 * 60 * 1000;

/** Un rând care se termină peste `zile` (negativ = s-a terminat deja). */
const rand = (status: string, zile: number) => ({
  status,
  current_period_end: new Date(Date.now() + zile * ZI).toISOString(),
});

describe('deriveState — cine trece de poartă', () => {
  it('fără rând de abonament, nu s-a plătit niciodată', () => {
    expect(deriveState(null)).toBe('no_subscription');
  });

  it.each([
    // [starea din bază, zile până la sfârşitul perioadei, starea aşteptată]
    ['active', 10, 'active'],
    ['active', -1, 'grace'], // în cele 7 zile de graţie
    ['active', -6.9, 'grace'],
    ['active', -8, 'expired'], // graţia s-a terminat
    ['trial', 5, 'trial'],
    ['trial', -1, 'grace'],
    ['trial', -8, 'expired'],
    ['suspended', 3, 'suspended'], // plata se reîncearcă, dar omul lucrează
    ['suspended', -6.9, 'suspended'],
    ['suspended', -8, 'expired'],
    ['cancelled', 3, 'grace'], // a anulat, dar a plătit luna
    ['cancelled', -6.9, 'grace'],
    ['cancelled', -8, 'expired'],
    ['expired', 100, 'expired'], // scris explicit „expirat" — ceasul nu contează
  ])('„%s" cu %s zile rămase → %s', (status, zile, asteptat) => {
    expect(deriveState(rand(status, zile as number))).toBe(asteptat);
  });

  /* Dacă baza creşte o stare nouă pe care nimeni n-a adus-o aici, nu inventăm
     acces pentru un cuvânt pe care nu-l ştim. */
  it('o stare necunoscută nu deschide uşa', () => {
    expect(deriveState(rand('ceva-ce-nu-stim', 100))).toBe('expired');
    expect(deriveState(rand('', 100))).toBe('expired');
  });
});

describe('ACTIVE_STATES — lista celor care intră', () => {
  it('e exact lista aşteptată', () => {
    expect([...ACTIVE_STATES].sort()).toEqual(['active', 'grace', 'suspended', 'trial']);
  });

  /**
   * 🟥 Legătura cu garda din bază.
   *
   * `trg_abonamentul_cere_dovada_platii` (migrarea 20260812134027) refuză un
   * rând care DĂ ACCES fără un motiv scris. Ca să ştie ce înseamnă „dă acces",
   * declanşatorul are propria listă, în vocabularul BAZEI:
   *
   *     new.status in ('trial', 'active', 'suspended', 'cancelled')
   *
   * Lista de aici e în vocabularul PORŢII, care are pe deasupra starea
   * calculată `grace` (nu se scrie niciodată în bază — o naşte ceasul din
   * `cancelled`, `active` sau `trial` expirate).
   *
   * Testul ăsta ţine cele două liste faţă în faţă. Dacă cineva schimbă una
   * fără cealaltă, aici pică — şi vede exact ce trebuie să schimbe în migrare.
   */
  it('se potriveşte cu lista din declanşatorul bazei', () => {
    /** Copiat, cuvânt cu cuvânt, din migrarea 20260812134027. */
    const DA_ACCES_IN_BAZA = ['trial', 'active', 'suspended', 'cancelled'];

    /* Stările pe care poarta le lasă înăuntru, traduse înapoi în cuvintele
       bazei: `grace` nu e o stare stocată, ci felul în care poarta numeşte un
       `cancelled` (sau un `active`/`trial` expirat) aflat încă în cele 7 zile. */
    const daAccesInPoarta = new Set<string>();
    for (const stocata of DA_ACCES_IN_BAZA) {
      // 3 zile rămase: încă în perioadă. -3 zile: în graţie.
      daAccesInPoarta.add(deriveState(rand(stocata, 3)));
      daAccesInPoarta.add(deriveState(rand(stocata, -3)));
    }

    // Fiecare stare pe care baza o consideră „cu acces" chiar deschide poarta.
    for (const stare of daAccesInPoarta) {
      expect(ACTIVE_STATES).toContain(stare);
    }

    // Şi invers: nicio stare stocată din afara listei bazei nu deschide poarta.
    for (const stocata of ['expired']) {
      expect(ACTIVE_STATES).not.toContain(deriveState(rand(stocata, 3)));
    }
  });
});
