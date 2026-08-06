import { describe, expect, it } from 'vitest';
import { randInLei, sumaRandurilorInLei } from '../randCuMoneda';

/**
 * Service-ul e singurul modul care își ține moneda PE RÂND — fiecare comandă
 * are `currency` și `exchange_rate` ale ei. Trei ecrane citeau aceleași comenzi
 * și doar unul se uita la coloanele alea.
 *
 * Măsurat pe datele vii: 15 comenzi în lei (42.696) + 2 în euro (385) se adunau
 * ca 43.081 — adică 385 € numărați ca 385 lei, de cinci ori sub adevăr.
 *
 * Regula trăia într-un `useMemo` din `useReportData.ts`, deci nu putea fi
 * refolosită. Acum e aici, unde o văd toți cei trei apelanți.
 */

const LEI = { currency: 'RON', exchange_rate: null };
const EURO_CU_CURS = { currency: 'EUR', exchange_rate: 5 };
const EURO_FARA_CURS = { currency: 'EUR', exchange_rate: null };

describe('randInLei', () => {
  it('lasă suma în lei neatinsă', () => {
    expect(randInLei(LEI, 1000, 5)).toBe(1000);
  });

  it('aduce euro în lei cu cursul PROPRIU al rândului', () => {
    // Cursul rândului (înghețat la emitere) bate cursul de azi: o comandă din
    // trecut se raportează la cursul ei, nu la cel curent.
    expect(randInLei(EURO_CU_CURS, 100, 6)).toBe(500);
  });

  it('cade pe cursul de rezervă când rândul n-are unul', () => {
    expect(randInLei(EURO_FARA_CURS, 100, 5)).toBe(500);
  });

  it('întoarce null pentru euro fără niciun curs — nu presupune lei', () => {
    // Ăsta e bug-ul propriu-zis: `return sum + amount` trata suma în euro drept
    // lei. Un rezultat lipsă se vede pe ecran; unul greșit nu.
    expect(randInLei(EURO_FARA_CURS, 100, null)).toBeNull();
  });

  it('tratează o monedă necunoscută sau lipsă ca lei', () => {
    // `service_orders.currency` are `DEFAULT 'RON'`; un null istoric înseamnă lei.
    expect(randInLei({ currency: null, exchange_rate: null }, 250, 5)).toBe(250);
  });

  it('tratează suma lipsă ca zero, nu ca necalculabil', () => {
    // `labor_total`/`parts_total` sunt opționale pe o comandă doar cu piese.
    expect(randInLei(LEI, null, 5)).toBe(0);
    expect(randInLei(EURO_CU_CURS, null, 5)).toBe(0);
  });
});

describe('sumaRandurilorInLei', () => {
  it('adună lei și euro în aceeași unitate', () => {
    const comenzi = [
      { ...LEI, total_amount: 42_696 },
      { ...EURO_CU_CURS, total_amount: 385 },
    ];
    // 42.696 lei + 385 € × 5 = 44.621 lei. Înainte ieșea 43.081.
    expect(sumaRandurilorInLei(comenzi, (o) => o.total_amount, 5)).toBe(44_621);
  });

  it('sare peste rândul necalculabil în loc să-l numere ca lei', () => {
    const comenzi = [
      { ...LEI, total_amount: 1000 },
      { ...EURO_FARA_CURS, total_amount: 100 },
    ];
    expect(sumaRandurilorInLei(comenzi, (o) => o.total_amount, null)).toBe(1000);
  });

  it('dă zero pe listă goală', () => {
    const goala: { currency: string; total_amount: number }[] = [];
    expect(sumaRandurilorInLei(goala, (o) => o.total_amount, 5)).toBe(0);
  });
});
