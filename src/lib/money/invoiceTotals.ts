/**
 * „Cât s-a facturat" — o singură dată, pentru toate ecranele.
 *
 * ## Cele două greșeli pe care le repară
 *
 * **1. Adună monede diferite.** `invoices.currency` e pe rând: facturile create
 * din vânzări sunt în EURO, cele din dialogul manual în LEI. Un
 * `reduce((s, i) => s + i.total_with_vat)` peste ambele adună euro cu lei și
 * afișează rezultatul cu o singură etichetă. Nu arată stricat — arată ca un
 * număr.
 *
 * **2. Numără ce nu e factură.** Proforma e o ofertă de plată. Pe baza de test,
 * 7 proforme însumând 227.003 RON intrau în „Total facturat" lângă 9 facturi
 * reale de 455.622 — o treime din cifra raportată nu era facturată.
 *
 * ## Regula pentru cursul lipsă
 *
 * Identică cu `get_invoice_kpis` din bază, fiindcă e aceeași întrebare pusă din
 * alt loc: cursul e cel ÎNGHEȚAT pe factură la emitere (`exchange_rate_used`),
 * altfel cel curent. O factură în euro fără niciun curs **nu intră** în total și
 * se numără separat, ca ecranul să poată spune că totalul e incomplet.
 *
 * Un total incomplet declarat ca atare e util. Unul completat cu zerouri e o
 * minciună care arată exact ca adevărul.
 *
 * Storno-ul nu are tratament special: `create_storno_invoice` scrie sumele
 * negativ, deci adunarea îl scade singură.
 */

import { esteDocumentFiscal } from '../invoices/tipDocument';
import { invoiceCurrency } from './index';

/** Strict ce e nevoie ca să se poată aduna — nu tot rândul de factură. */
export interface FacturaDeAdunat {
  invoice_type: string;
  /** Exprimat în moneda din `currency`. */
  total_with_vat: number | null;
  /** `invoices.currency` — NOT NULL, CHECK (RON|EUR). */
  currency: string;
  /** Cursul îngheţat la emitere. `null` pentru facturile vechi. */
  exchange_rate_used: number | null;
}

export interface TotalFacturat {
  /** Suma în LEI a facturilor care au putut fi convertite. */
  totalRon: number;
  /** Facturi în euro lăsate afară fiindcă n-aveau niciun curs. */
  faraCurs: number;
  /** Documente nefiscale ignorate (proforme). Zero înseamnă „totalul e complet". */
  ignorateNefiscale: number;
}

/**
 * Adună facturile în LEI. Consumatorii afișează rezultatul cu
 * `fmt(totalRon, 'RON')`, deci comutatorul de monedă îl convertește mai departe.
 *
 * @param cursCurent cursul BNR de azi, folosit doar când factura n-a înghețat unul.
 */
export function sumaFacturilorRon(
  facturi: readonly FacturaDeAdunat[],
  cursCurent: number | null
): TotalFacturat {
  let totalRon = 0;
  let faraCurs = 0;
  let ignorateNefiscale = 0;

  for (const factura of facturi) {
    if (!esteDocumentFiscal(factura.invoice_type)) {
      ignorateNefiscale += 1;
      continue;
    }

    const suma = factura.total_with_vat ?? 0;

    if (invoiceCurrency(factura.currency) === 'RON') {
      totalRon += suma;
      continue;
    }

    const curs = factura.exchange_rate_used ?? cursCurent;
    if (curs == null || !Number.isFinite(curs) || curs <= 0) {
      faraCurs += 1;
      continue;
    }
    totalRon += suma * curs;
  }

  return { totalRon, faraCurs, ignorateNefiscale };
}
