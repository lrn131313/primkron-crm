import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnCurrency } from '@/lib/money/currencyRegistry';

/**
 * Avansul la rezervarea unei mașini e în LEI, ca pe formular.
 *
 * # Ce se vedea pe ecran
 *
 * Toate trei formularele de rezervare cer „Sumă avans **(RON)**". Cinci ecrane
 * afișau cifra ca **euro**. Cine tastase 3.555 de lei vedea scris 18.600 — de
 * cinci ori mai mult, pe un ecran care tocmai îi ceruse lei.
 *
 * # Cum s-a stabilit că e lei, nu euro
 *
 * Nu din citirea codului — codul se contrazicea singur. Din date. Cele trei
 * rezervări cu avans din bază, puse lângă prețul mașinii:
 *
 *     avans    mașină                  preț cerut   avans/preț dacă e EUR
 *     35.000   Mercedes-Benz GLC 300    52.000 €           67 %
 *      3.555   Volvo XC60 T6            55.000 €          6,5 %
 *     34.500   Hyundai Tucson N Line    29.500 €        ► 117 % ◄
 *
 * Rândul al treilea rezolvă întrebarea: un avans de 117 % din preț nu există.
 * Nimeni nu lasă drept garanție mai mult decât costă mașina. Citit ca lei, dă
 * 22 % — un avans absolut obișnuit. Celelalte două ies la 13 % și 1,2 %, tot
 * firești.
 *
 * # De ce a durat să se vadă
 *
 * Registrul monedelor declara coloana „EUR", cu justificarea „avans din prețul
 * de vânzare (EUR)" — o deducție, nu o măsurătoare. Apoi cineva a observat că
 * `ReservationViewDialog` scria „RON" și a „reparat" formatterul ca să scrie
 * „EUR", ca să se potrivească cu registrul. A lăsat și un comentariu sigur pe
 * el: „e un avans din prețul de vânzare, care se introduce în euro". Se
 * introduce în lei; scria pe formular, la trei metri distanță.
 *
 * Așa se propagă o greșeală: o presupunere trecută în registru devine sursa de
 * adevăr, iar ecranele care spuneau adevărul sunt „corectate" după ea.
 *
 * # Ce păzește testul
 *
 * Că cele trei formulare, registrul și cele cinci afișări spun toate același
 * lucru. `tsc` nu leagă niciodată o etichetă scrisă de mână de un literal de
 * monedă din alt fișier.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

/** Cele trei locuri prin care intră un avans de rezervare. */
const FORMULARE = [
  'src/components/customers/ReserveCarDialog.tsx',
  'src/components/customers/ReservationEditDialog.tsx',
  'src/components/cars/CarReserveDialog.tsx',
] as const;

/** Cele cinci locuri care îl arată înapoi. */
const AFISARI = [
  'src/components/cars/detail/CarReservationsTab.tsx',
  'src/components/cars/detail/CarDetailKPIs.tsx',
  'src/components/customers/ReservationsTab.tsx',
  'src/components/customers/CustomerDetailKPIs.tsx',
  'src/components/customers/ReservationViewDialog.tsx',
] as const;

describe('avansul la rezervare', () => {
  it('registrul îl declară în lei, ca eticheta de pe formular', () => {
    expect(columnCurrency('car_reservations', 'deposit_amount')).toBe('RON');
  });

  it.each(FORMULARE)('%s cere explicit lei', (cale) => {
    expect(citeste(cale)).toMatch(/Sumă avans \(RON\)/);
  });

  it.each(AFISARI)('%s nu îl mai afișează ca euro', (cale) => {
    const sursa = citeste(cale);
    expect(sursa, 'deposit_amount declarat EUR').not.toMatch(/deposit_amount[^)\n]*'EUR'/);
    expect(sursa, 'totalDepositValue declarat EUR').not.toMatch(/totalDepositValue[^)\n]*'EUR'/);
  });

  it('fișa rezervării ascultă comutatorul, nu are formatter propriu de euro', () => {
    // Avea un `Intl.NumberFormat` local cu `currency: 'EUR'` fix: pe lângă
    // unitatea greșită, ignora și butonul RON/EUR din antet.
    const sursa = citeste('src/components/customers/ReservationViewDialog.tsx');
    expect(sursa).not.toMatch(/currency:\s*'EUR'/);
    expect(sursa).toContain('useCurrencyFormat');
  });
});
