import type { ContractType } from '@/hooks/useContracts';

/** Types that legally represent a sale contract (signed ⇒ car sold). */
export const SALES_CONTRACT_TYPES: ContractType[] = ['cvc_cadru', 'cvc_national'];

/** Annex types — children of a cvc_cadru parent contract. */
export type AnnexType = 'anexa_spec' | 'gdpr' | 'pvr';

/** Ordered Anexa 1 → 3 — drives package-generation sequence + checkbox rows. */
export const ANNEX_TYPE_ORDER: AnnexType[] = ['anexa_spec', 'gdpr', 'pvr'];

export const ANNEX_TYPES: ContractType[] = ANNEX_TYPE_ORDER;

/**
 * Short UI labels for the package checkboxes / failure reports. The full
 * labels („Anexa 1 — Specificație autoturism" etc.) live in CONTRACT_TYPES
 * and the document_types registry.
 */
export const ANNEX_SHORT_LABELS: Record<AnnexType, string> = {
  anexa_spec: 'Anexa 1 — Specificație',
  gdpr: 'Anexa 2 — Acord GDPR',
  pvr: 'Anexa 3 — PV Predare-Primire',
};

/**
 * Types whose create/edit form shows the financial section (price entry).
 * Distinct from SALES_CONTRACT_TYPES: an ofertă carries a price but is not
 * a sale contract; gdpr/pvr/test_drive carry no price at all.
 */
export const FINANCIAL_DOC_TYPES: ContractType[] = [
  'oferta',
  'cvc_cadru',
  'cvc_national',
  'anexa_spec',
];

/** The only type that can be a parent of annexes. */
export const PARENT_CONTRACT_TYPE: ContractType = 'cvc_cadru';

// Predicates accept `string` on purpose: callers pass DB-sourced slugs that
// may sit outside the compile-time union (legacy rows pre-wipe, per-dealer
// customs).
export const isAnnexType = (t: string): t is AnnexType =>
  ANNEX_TYPE_ORDER.some((annex) => annex === t);

export const isSalesContractType = (t: string): boolean =>
  SALES_CONTRACT_TYPES.some((sales) => sales === t);

export const isFinancialDocType = (t: string): boolean =>
  FINANCIAL_DOC_TYPES.some((fin) => fin === t);

/** All active types support PDF + e-sign in the new world — no scattered allowlists. */
