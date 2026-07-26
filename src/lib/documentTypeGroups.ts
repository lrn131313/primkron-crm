import type { ContractType } from '@/hooks/useContracts';
import type { PriceCurrencyStyle } from '@/lib/contractFieldFormat';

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

/**
 * Types whose TEMPLATE PRINTS `sale_price`, so a missing or zero price would
 * render „0 EUR" on a document handed to a client (2026-07-25):
 *   oferta       → „VALOARE PLATĂ (Pachet beneficii inclus)"
 *   cvc_cadru    → the contract price line
 *   cvc_national → `sale.price_lei` + `sale.price_lei_words`, both derived
 *                  from `sale_price` (they resolve to null without it)
 *
 *   anexa_spec   → „VALOARE PLATĂ", repus 2026-07-26 din draft [p016]. Cât timp
 *                  tipărea doar `car.list_price` nu cerea preț de vânzare; acum
 *                  îl tipărește, deci fără el anexa iese cu „— ".
 */
export const PRICE_REQUIRED_DOC_TYPES: ContractType[] = [
  'oferta',
  'cvc_cadru',
  'cvc_national',
  'anexa_spec',
];

/**
 * Types whose template prints the FULL price breakdown — preț de listă,
 * reducere comercială și valoare de plată, una sub alta. Doar la ele are sens
 * verificarea aritmetică între cele trei sume (2026-07-26): cvc_cadru tipărește
 * o singură cifră, deci acolo o nepotrivire nu ajunge pe hârtie… decât prin
 * Anexa 1, care moștenește sumele de la contractul cadru — de asta DateTab
 * adaugă `cvc_cadru` la listă când e bifată generarea anexei.
 */
export const PRICE_BREAKDOWN_DOC_TYPES: ContractType[] = ['oferta', 'anexa_spec'];

export const printsPriceBreakdown = (t: string | undefined): boolean =>
  !!t && PRICE_BREAKDOWN_DOC_TYPES.some((doc) => doc === t);

/**
 * Cum își scrie fiecare document moneda. Nu e stil, e fidelitate: verificat în
 * toate cele 6 drafturi, «euro» apare DOAR în contractul cadru („17.950 euro",
 * art. 4.1), «€» DOAR în ofertă și Anexa 1 („21.900€", lipit, pe cele trei linii
 * de preț), iar „EUR" nu apare nicăieri.
 *
 * Implicit e `euro` (cuvântul): singurul tip care lipsește din listă și
 * tipărește sume e cvc_national — dar el le tipărește în LEI, prin
 * `sale.price_lei`. Un slug custom de dealer nimerește tot pe cuvânt, care se
 * citește natural în frază („la suma de X euro").
 */
const PRICE_CURRENCY_STYLE_BY_DOC_TYPE: Partial<Record<string, PriceCurrencyStyle>> = {
  oferta: 'symbol',
  anexa_spec: 'symbol',
};

export const priceCurrencyStyleFor = (t: string | undefined): PriceCurrencyStyle =>
  (t ? PRICE_CURRENCY_STYLE_BY_DOC_TYPE[t] : undefined) ?? 'euro';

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

export const requiresSalePrice = (t: string | undefined): boolean =>
  !!t && PRICE_REQUIRED_DOC_TYPES.some((priced) => priced === t);

/** All active types support PDF + e-sign in the new world — no scattered allowlists. */
