/**
 * Aritmetică cu bani — conversia e ÎNTOTDEAUNA explicită.
 *
 * Regula unică: două sume nu se adună și nu se scad până nu sunt în aceeași
 * monedă, iar aducerea la aceeași monedă cere un curs dat pe față. Fără curs nu
 * există rezultat — funcțiile întorc `null`, niciodată o cifră aproximativă.
 *
 * ## De ce `null` și nu o valoare implicită
 *
 * Codul avea `DEFAULT_EXCHANGE_RATE = 4.97`, o constantă scrisă de mână. O marjă
 * calculată cu un curs greșit arată exact ca o marjă calculată corect: e un
 * număr plauzibil, în formatul așteptat, fără niciun semn că e fals. „Nu se
 * poate calcula" e un răspuns onest care se vede pe ecran; un număr inventat
 * ajunge în decizii de preț.
 *
 * Vezi `./currencyRegistry` pentru unitatea fiecărei coloane și pentru istoricul
 * complet al problemei.
 */

import type { Currency } from './currencyRegistry';

export type { Currency, CurrencyDeclaration } from './currencyRegistry';
export { columnCurrency, MONEY_COLUMNS } from './currencyRegistry';

/** Moneda în care se fac toate agregările. Vezi registrul pentru justificare. */
export const CANONICAL_CURRENCY: Currency = 'RON';

/**
 * Îngustează `invoices.currency` (coloană `text`) la tipul `Currency`.
 *
 * Coloana are `CHECK (currency in ('RON','EUR'))` din migrarea
 * `invoices_trigger_declare_euro_currency`, deci altă valoare nu poate ajunge
 * în bază. Funcția ARUNCĂ în loc să presupună lei: dacă execuția ajunge aici,
 * constrângerea a fost scoasă — iar o factură în euro afișată ca lei e exact
 * bug-ul pentru care există toată familia asta de funcții.
 */
export function invoiceCurrency(value: string): Currency {
  if (value === 'RON' || value === 'EUR') return value;
  throw new Error(
    `Monedă necunoscută pe factură: „${value}". ` +
      'Coloana invoices.currency are CHECK (RON|EUR) — lipsește constrângerea?'
  );
}

/** O sumă care își poartă unitatea. Există ca să nu mai existe „un număr". */
export interface Money {
  readonly amount: number;
  readonly currency: Currency;
}

export const ron = (amount: number): Money => ({ amount, currency: 'RON' });
export const eur = (amount: number): Money => ({ amount, currency: 'EUR' });

function isUsableRate(rate: number | null | undefined): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
}

/**
 * Convertește o sumă între lei și euro. `null` dacă lipsește suma sau cursul.
 *
 * `rate` e ÎNTOTDEAUNA lei-pentru-un-euro (cursul BNR, ~5,2), în orice direcție
 * s-ar face conversia. Un singur sens pentru curs elimină clasa de erori „am
 * înmulțit unde trebuia să împart".
 */
export function convertAmount(
  amount: number | null | undefined,
  from: Currency,
  to: Currency,
  rate: number | null | undefined
): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  if (from === to) return amount;
  if (!isUsableRate(rate)) return null;
  return from === 'EUR' ? amount * rate : amount / rate;
}

/** Aduce o sumă în lei — moneda de calcul. `null` dacă nu se poate. */
export function toRon(
  amount: number | null | undefined,
  from: Currency,
  rate: number | null | undefined
): number | null {
  return convertAmount(amount, from, 'RON', rate);
}

/** Aduce o sumă în euro. `null` dacă nu se poate. */
export function toEur(
  amount: number | null | undefined,
  from: Currency,
  rate: number | null | undefined
): number | null {
  return convertAmount(amount, from, 'EUR', rate);
}

/**
 * Marja unei mașini: preț de vânzare (euro) minus cost total (lei).
 *
 * Scădere între unități diferite — motivul pentru care funcția asta există în
 * loc de un `-` scris la fața locului. Codul avea `list_price - total_cost` în
 * cel puțin nouă locuri din rapoarte, ceea ce dădea o „marjă" negativă enormă la
 * un dealer care își trecuse corect prețurile în euro, fiindcă scădea ~90.000
 * lei dintr-un preț de ~18.000 euro.
 *
 * Ambele sume ajung în lei înainte de scădere. Fără curs, rezultatul e `null` —
 * raportul afișează „—", nu o pierdere inventată.
 *
 * **Costul zero NU e cost.** `cars.total_cost` e GENERATED din `price_ron` plus
 * costurile opționale, iar prețul de achiziție e obligatoriu — deci zero
 * înseamnă „nu s-a completat nimic", nu „mașina a fost gratis". Fără regula
 * asta, o mașină cu fișa necompletată raportează marjă egală cu întregul preț
 * de vânzare, adică profit curat. Regula trăia doar în `useReportData`; acum e
 * aici, unde o văd toți apelanții.
 */
export function marginRon(input: {
  /** Preț de vânzare sau de listă, în EURO (`cars.list_price`, `sales.sale_price`). */
  salePriceEur: number | null | undefined;
  /** Cost total, în LEI (`cars.total_cost`, `contracts.cost_at_signing`). */
  totalCostRon: number | null | undefined;
  /** Lei pentru un euro. Fără el nu există marjă. */
  rate: number | null | undefined;
}): number | null {
  const { salePriceEur, totalCostRon, rate } = input;
  if (totalCostRon == null || !Number.isFinite(totalCostRon)) return null;
  if (totalCostRon <= 0) return null;
  const saleRon = toRon(salePriceEur, 'EUR', rate);
  if (saleRon == null) return null;
  return saleRon - totalCostRon;
}

/** Marja ca procent din prețul de vânzare. `null` dacă marja nu se poate calcula. */
export function marginPercent(input: {
  salePriceEur: number | null | undefined;
  totalCostRon: number | null | undefined;
  rate: number | null | undefined;
}): number | null {
  const margin = marginRon(input);
  if (margin == null) return null;
  const saleRon = toRon(input.salePriceEur, 'EUR', input.rate);
  if (saleRon == null || saleRon === 0) return null;
  return (margin / saleRon) * 100;
}
