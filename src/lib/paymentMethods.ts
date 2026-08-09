/**
 * Single source of truth for contract payment methods.
 *
 * Before 2026-07-25 three separate label maps drifted apart (DocumentIdentityCard,
 * ContractsList, and a third in `documentTemplates` — dead code, deleted
 * 2026-08-07) and NONE matched the DB allowlist —
 * the wizard offered `credit_bancar` / `rate_dealer` while the CHECK constraint
 * rejected them, so picking either raised 23514 on save for every financial
 * document. The constraint now matches this list (migration
 * `contracts_payment_method_allow_credit_and_dealer_installments`); keep the two
 * in lockstep — adding an option here without the migration reintroduces the bug.
 */

/** Values selectable in the document wizard, in display order. */
export const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Numerar' },
  { value: 'bank_transfer', label: 'Transfer bancar' },
  { value: 'leasing', label: 'Leasing' },
  { value: 'credit_bancar', label: 'Credit bancar' },
  { value: 'rate_dealer', label: 'Rate dealer' },
] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHOD_OPTIONS)[number]['value'];

/**
 * Display labels for every value the DB accepts — the 5 selectable ones plus
 * `financing` and `rate`, legacy values kept in the CHECK so historical rows
 * still render a Romanian label instead of a raw slug.
 */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  ...Object.fromEntries(PAYMENT_METHOD_OPTIONS.map((o) => [o.value, o.label])),
  financing: 'Finanțare',
  rate: 'Rate',
};

/** Romanian label for a stored value; unknown values pass through unchanged. */
export const paymentMethodLabel = (value: string | null | undefined): string | null =>
  value ? (PAYMENT_METHOD_LABELS[value] ?? value) : null;
