/**
 * D-U6 — formatters that produce the exact text rendered inside contract
 * variable chips. Sharing them between `documentVariablesContext` (the
 * runtime resolver) and the Sale → Contract sync flow guarantees that
 * the diff the agent sees on save matches the chip text in the document.
 */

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
 */
export const formatContractPriceEUR = (value: number | null | undefined): string => {
  if (value == null) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};
