/**
 * Sume care își poartă moneda pe rând.
 *
 * Majoritatea coloanelor de bani au o unitate fixă, scrisă în registru
 * (`./currencyRegistry`). Service-ul face altfel: fiecare comandă are propriile
 * `currency` și `exchange_rate`, îngheţate la emitere. Registrul numește modelul
 * ăsta singurul corect — dar el funcționează doar dacă cine citește suma
 * citește și moneda de lângă ea.
 *
 * # Ce se vedea pe ecran
 *
 * Fișa unei mașini arăta „Cost total service: 385 RON" pentru o comandă emisă
 * în euro — adică 385 € tratați ca 385 lei, de cinci ori sub adevăr. Pe cifra
 * asta se sprijină judecata „cât am băgat în mașina asta".
 *
 * Măsurat pe datele vii: 15 comenzi în lei (42.696) și 2 în euro (385) se
 * adunau ca 43.081 în loc de ~44.621.
 *
 * # De ce aici
 *
 * Regula era scrisă corect, dar înăuntrul unui `useMemo` din
 * `src/hooks/useReportData.ts`, deci nu putea fi refolosită. Celelalte două
 * ecrane care citesc aceleași comenzi și-au scris fiecare varianta lui, iar
 * amândouă au ratat-o. Un `+` scris la fața locului nu poate ști ce unitate are
 * numărul din dreapta lui.
 */

import { toRon } from './index';

/** Un rând care își poartă moneda: `service_orders`, `invoices`. */
export interface RandCuMoneda {
  /** `'RON'` | `'EUR'`. Null sau necunoscut ⇒ lei (coloanele au `DEFAULT 'RON'`). */
  currency?: string | null;
  /** Lei pentru un euro, îngheţat la emitere. Are prioritate față de cursul de azi. */
  exchange_rate?: number | null;
}

/**
 * Aduce în lei o sumă de pe un rând care își poartă moneda.
 *
 * `null` doar când rândul e în euro și nu există niciun curs — nici al lui, nici
 * cel de rezervă. O sumă lipsă (`null`) numără zero: `labor_total` e opțional pe
 * o comandă doar cu piese, iar zero nu e o necunoscută.
 */
export function randInLei(
  rand: RandCuMoneda,
  suma: number | null | undefined,
  cursDeRezerva: number | null | undefined
): number | null {
  const moneda = rand.currency === 'EUR' ? 'EUR' : 'RON';
  return toRon(suma ?? 0, moneda, rand.exchange_rate || cursDeRezerva);
}

/**
 * Suma în lei a rândurilor convertibile.
 *
 * Un rând necalculabil iese din total în loc să fie numărat cu unitatea greșită
 * — aceeași alegere ca peste tot în `./index`: mai bine lipsește din raport
 * decât să tragă totalul într-o direcție inventată.
 */
export function sumaRandurilorInLei<T extends RandCuMoneda>(
  randuri: readonly T[],
  suma: (rand: T) => number | null | undefined,
  cursDeRezerva: number | null | undefined
): number {
  return randuri.reduce((total, rand) => {
    const inLei = randInLei(rand, suma(rand), cursDeRezerva);
    return inLei == null ? total : total + inLei;
  }, 0);
}
