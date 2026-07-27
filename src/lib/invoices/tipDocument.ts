/**
 * Care tipuri de factură sunt DOCUMENTE FISCALE.
 *
 * ## De ce e un fapt separat, nu un `if` scris la fața locului
 *
 * Faptul „proforma nu e document fiscal" avea deja două consecințe în cod, în
 * module care nu se cunosc între ele:
 *
 * 1. **e-Factura** — proforma nu primește cod UNTDID 1001 și nu se transmite la
 *    ANAF. (Pagina de factură îi punea codul 325 și o trimitea, adică raporta o
 *    ofertă de plată drept act fiscal.)
 * 2. **Rapoarte și KPI** — proforma nu intră în „Total facturat". Nimeni n-a
 *    ținut minte partea asta: pe baza de test, 7 proforme însumând 227.003 RON
 *    se raportau ca facturi emise, adică o treime dintr-un total pe care un
 *    dealer l-ar fi luat drept cifră de afaceri.
 *
 * Acelaşi fapt, aplicat o dată și uitat o dată. De aceea stă aici, singur, iar
 * consumatorii îl derivă.
 *
 * ## Ce NU e o excepție
 *
 * `storno` E document fiscal și INTRĂ în total. Nu trebuie scăzut cu mâna:
 * `create_storno_invoice` scrie sumele NEGATIVE (`-total_with_vat`), deci o
 * adunare obișnuită îl scade singură. Un `abs()` sau o scădere explicită pe
 * undeva ar dubla stornarea.
 */

/**
 * Ordinea nu contează, apartenența da. `proforma` lipsește intenționat.
 *
 * Tipul derivat din listă e ce face compilatorul să enumere consecințele: un
 * tip nou adăugat aici nu compilează până nu primește și cod UNTDID în
 * `mapInvoiceToXmlData`.
 */
export const TIPURI_FISCALE = ['standard', 'advance', 'storno'] as const;

export type TipFiscal = (typeof TIPURI_FISCALE)[number];

/**
 * `true` pentru documentele care se raportează fiscal — deci și cele care se
 * transmit prin e-Factura, și cele care se adună în „Total facturat".
 */
export function esteDocumentFiscal(invoiceType: string): invoiceType is TipFiscal {
  return (TIPURI_FISCALE as readonly string[]).includes(invoiceType);
}
