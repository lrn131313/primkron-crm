/**
 * D-U6 — formatters that produce the exact text rendered inside contract
 * variable chips. Sharing them between `documentVariablesContext` (the
 * runtime resolver) and the Sale → Contract sync flow guarantees that
 * the diff the agent sees on save matches the chip text in the document.
 */

export const formatContractPriceEUR = (value: number | null | undefined): string => {
  if (value == null) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(value);
};
