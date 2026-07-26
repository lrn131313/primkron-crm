/**
 * D-U6 — formatters that produce the exact text rendered inside contract
 * variable chips. Sharing them between `documentVariablesContext` (the
 * runtime resolver) and the Sale → Contract sync flow guarantees that
 * the diff the agent sees on save matches the chip text in the document.
 */

/**
 * Cum se scrie moneda. NU e o preferință de stil — fiecare draft al partenerului
 * își scrie prețul altfel, iar noi tipărim ce scrie draftul lui:
 *   `euro`   → „17.950 euro"  — contractul cadru (Draft_Contract_Cadru, art. 4.1)
 *   `symbol` → „21.900€"      — oferta și Anexa 1 (cele trei linii de preț)
 * Verificat în toate cele 6 drafturi: «euro» apare doar în cadru, «€» doar în
 * ofertă și anexă, iar „EUR" NU apare NICĂIERI — exact ce tipăream noi până azi.
 */
export type PriceCurrencyStyle = 'euro' | 'symbol';

/**
 * Zero zecimale, ca partenerul (decizie user 2026-07-26).
 *
 * `minimumFractionDigits: 0` ascundea zecimalele DOAR la valori întregi:
 * `maximumFractionDigits` rămânea 2, deci 17.950,50 ieșea „17.950,5 EUR" — un
 * format care nu apare în niciun draft. Toate sumele din folder sunt scrise cu
 * punct la mii și fără zecimale („17.950 euro", „21.900€", „21.600€").
 *
 * Rotunjirea e a AFIȘĂRII, nu a datelor: coloana rămâne cu bani, iar calculele
 * (rest de plată, conversia în lei) folosesc valoarea exactă. Un preț nerotund
 * se tipărește rotunjit — dacă asta devine o problemă, fixul e la introducere,
 * nu aici.
 *
 * Formatăm DOAR cifrele și lipim moneda noi: `style: 'currency'` nu putea da
 * nici „euro", nici „€" lipit, fiindcă ro-RO nu cunoaște decât codul ISO.
 *
 * Separatorul rămâne U+00A0 (spațiu insecabil), ca înainte. În draft e un spațiu
 * obișnuit, dar acolo e un dump de Word — pe hârtie „17.950" și „euro" n-au ce
 * căuta pe rânduri diferite. Arată identic, doar că nu se rupe.
 * ⚠️ De aceea o verificare pe „17.950 euro" scris cu spațiu normal EȘUEAZĂ deși
 * formatarea e corectă; compară pe cifre sau pe ` `.
 */
const NBSP = ' ';

export const formatContractPriceEUR = (
  value: number | null | undefined,
  style: PriceCurrencyStyle = 'euro'
): string => {
  if (value == null) return '—';
  const digits = new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
  return style === 'symbol' ? `${digits}€` : `${digits}${NBSP}euro`;
};
