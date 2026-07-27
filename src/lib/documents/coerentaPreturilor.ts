/**
 * „Prețurile documentului se leagă?" — o singură definiție.
 *
 * Relația tipărită pe ofertă și pe contractul cadru e:
 *
 *     preț de listă − reducere = preț final
 *
 * Din 27.07.2026 un document nu mai POATE ieși din ciornă încălcând-o: o
 * păzeşte trigger-ul `_contracts_preturi_coerente` din bază. Fișierul de față e
 * perechea din interfață, pentru documentele generate ÎNAINTE de gardă — ele
 * rămân în bază cu corpul îngheţat la creare, deci pot fi redescărcate și
 * retrimise azi. Măsurat pe baza de test: 8 documente, dintre care două tipăresc
 * preț final 0.
 *
 * Cele două trebuie să spună același lucru. Existau deja trei locuri care
 * puneau întrebarea asta — trigger-ul, formularul (`reconcilePriceTriple`) și
 * pagina de detaliu — iar a treia era scrisă de mână. De aceea are nume.
 */

export interface PreturiDocument {
  status: string;
  /** EURO. `null` pe tipurile de document care tipăresc doar prețul final. */
  list_price_at_signing: number | null;
  discount: number | null;
  sale_price: number | null;
}

/** Toleranță de un ban — aceeași ca în trigger-ul din bază. */
const TOLERANTA = 0.01;

/**
 * Prețul final pe care ar trebui să-l tipărească documentul, sau `null` când
 * relația nu se aplică (lipsește prețul de listă sau cel final).
 */
export function pretFinalAsteptat(doc: PreturiDocument): number | null {
  if (doc.list_price_at_signing == null || doc.sale_price == null) return null;
  return doc.list_price_at_signing - (doc.discount ?? 0);
}

/**
 * `true` doar pentru documentele care **se contrazic pe hârtie**.
 *
 * Ciornele sunt excluse deliberat: acolo se lucrează, iar formularul le
 * reconciliază la deschidere. Un avertisment pe fiecare ciornă în curs de
 * completare ar fi zgomot, iar zgomotul se învață să fie ignorat — inclusiv
 * atunci când, o dată din zece, e real.
 */
export function preturileSeContrazic(doc: PreturiDocument | null | undefined): boolean {
  if (doc == null || doc.status === 'draft') return false;
  const asteptat = pretFinalAsteptat(doc);
  if (asteptat == null) return false;
  return Math.abs((doc.sale_price ?? 0) - asteptat) > TOLERANTA;
}
