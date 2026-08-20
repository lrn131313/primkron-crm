import { describe, expect, it } from 'vitest';

import { ACTIVE_STATES, deriveState } from '@/hooks/useSubscriptionStatus';
import { ZILE_DE_GRATIE } from '@/lib/subscription/gratie';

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
 * ## Regula, aşa cum a hotărât-o ownerul (12 aug 2026)
 *
 * *„ai platit ai acces pana la urmatorul billing cycle, nu ai platit, nu ai
 * acces."*
 *
 * O singură întrebare: **mai e plătită ziua de azi?** Nu mai există fereastră
 * de graţie peste perioada plătită — erau 7 zile de CRM pe care nu le cumpărase
 * nimeni, şi le primea inclusiv cel care ANULASE.
 *
 * ## Singura excepţie, adăugată pe 20 aug 2026
 *
 * *„Accesul continuă cu +5 zile după expirarea abonamentului ca și cum, scadența
 * tot 5 zile."*
 *
 * Doar pentru `suspended` — omul căruia i-a picat plata reînnoirii. Şi nu e
 * gratis: în aceeaşi clipă i se emite factura pe luna aia, cu scadenţa fix în
 * ziua în care se închide uşa. E un termen de plată, nu o favoare. Cine a
 * ANULAT nu primeşte nimic — n-are ce plăti, şi-a dus luna la capăt.
 *
 * Numărul nu se scrie aici: se citeşte din `@/lib/subscription/gratie`, iar
 * `gratiaEUnSingurNumar.test.ts` îl ţine faţă în faţă cu cel din bază.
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
    // [starea din bază, zile până la sfârşitul perioadei plătite, starea aşteptată]
    ['active', 10, 'active'],
    ['trial', 5, 'trial'],
    ['suspended', 3, 'suspended'], // reînnoirea a eşuat, dar luna e plătită
    ['cancelled', 3, 'grace'], // a anulat, dar duce la capăt ce a cumpărat

    // 🟥 Ziua în care se termină plata e ziua în care se termină accesul.
    ['active', -0.01, 'expired'],
    ['trial', -0.01, 'expired'],
    ['cancelled', -0.01, 'expired'],

    // Nici mai târziu nu se înmoaie.
    ['active', -3, 'expired'],
    ['cancelled', -3, 'expired'],

    // Excepţia: plata reînnoirii a picat, are factură cu scadenţă de plătit.
    ['suspended', -0.01, 'suspended'],
    ['suspended', -4, 'suspended'],
    ['suspended', -5.01, 'expired'], // scadenţa a trecut, gata

    ['expired', 100, 'expired'], // scris explicit „expirat" — ceasul nu contează
  ])('„%s" cu %s zile plătite rămase → %s', (status, zile, asteptat) => {
    expect(deriveState(rand(status, zile as number))).toBe(asteptat);
  });

  /* Dacă baza creşte o stare nouă pe care nimeni n-a adus-o aici, nu inventăm
     acces pentru un cuvânt pe care nu-l ştim. */
  it('o stare necunoscută nu deschide uşa', () => {
    expect(deriveState(rand('ceva-ce-nu-stim', 100))).toBe('expired');
    expect(deriveState(rand('', 100))).toBe('expired');
  });

  /* Controlul care ar fi prins vechea gaură: 7 zile după expirare intra oricine,
     inclusiv cel care anunţase că pleacă. */
  it('🟥 nicio zi de acces peste perioada plătită, în afară de plata picată', () => {
    for (const stare of ['active', 'trial', 'cancelled']) {
      for (const zileTrecute of [0, 1, 3, 6, 7]) {
        expect(deriveState(rand(stare, -zileTrecute - 0.01)), stare).toBe('expired');
      }
    }
  });

  it('🟥 fereastra celui suspendat e exact cât scrie în `gratie.ts`', () => {
    // Cu o clipă înainte de scadenţă e încă înăuntru; cu o clipă după, afară.
    expect(deriveState(rand('suspended', -ZILE_DE_GRATIE + 0.01))).toBe('suspended');
    expect(deriveState(rand('suspended', -ZILE_DE_GRATIE - 0.01))).toBe('expired');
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
   * Lista de aici e în vocabularul PORŢII, care are pe deasupra `grace` — o
   * stare care nu se scrie niciodată în bază: aşa numeşte poarta un `cancelled`
   * aflat încă în perioada plătită.
   *
   * Testul ţine cele două liste faţă în faţă. Dacă cineva schimbă una fără
   * cealaltă, aici pică — şi vede exact ce trebuie schimbat în migrare.
   */
  it('se potriveşte cu lista din declanşatorul bazei', () => {
    /** Copiat, cuvânt cu cuvânt, din migrarea 20260812134027. */
    const DA_ACCES_IN_BAZA = ['trial', 'active', 'suspended', 'cancelled'];

    for (const stocata of DA_ACCES_IN_BAZA) {
      // Cât timp perioada plătită ţine, fiecare dintre ele deschide poarta.
      expect(ACTIVE_STATES).toContain(deriveState(rand(stocata, 3)));
      // Şi niciuna nu mai deschide nimic după ce se închide uşa — pentru cel
      // suspendat asta e la capătul scadenţei, pentru ceilalţi chiar la capătul
      // perioadei plătite.
      const dupaInchidere = stocata === 'suspended' ? -ZILE_DE_GRATIE - 0.01 : -0.01;
      expect(deriveState(rand(stocata, dupaInchidere)), stocata).toBe('expired');
    }

    // Iar starea din afara listei bazei nu deschide poarta nici în perioadă.
    expect(ACTIVE_STATES).not.toContain(deriveState(rand('expired', 3)));
  });
});
