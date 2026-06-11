/**
 * Typed as string[] (NOT ContractType[]) until Task 15 rewrites the union —
 * 'gdpr'/'cvc_national' don't exist in ContractType yet (review C3 ordering fix).
 * Task 15 tightens these to ContractType[].
 */

/** Types that legally represent a sale contract (signed ⇒ car sold). */
export const SALES_CONTRACT_TYPES: string[] = ['cvc_cadru', 'cvc_national'];

/** Annex types — children of a cvc_cadru parent contract. */
export const ANNEX_TYPES: string[] = ['anexa_spec', 'gdpr', 'pvr'];

/**
 * Types whose create/edit form shows the financial section (price entry).
 * Distinct from SALES_CONTRACT_TYPES: an ofertă carries a price but is not
 * a sale contract; gdpr/pvr/test_drive carry no price at all.
 * string[] until Task 15 tightens the union.
 */
export const FINANCIAL_DOC_TYPES: string[] = ['oferta', 'cvc_cadru', 'cvc_national', 'anexa_spec'];

/** The only type that can be a parent of annexes. */
export const PARENT_CONTRACT_TYPE = 'cvc_cadru';

export const isAnnexType = (t: string): boolean => ANNEX_TYPES.includes(t);

/** All active types support PDF + e-sign in the new world — no scattered allowlists. */
