import type { ContractStatus } from '@/hooks/useContracts';

/**
 * Duplicate-document policy (2026-07-25).
 *
 * Until now nothing stopped a second identical document: the only guard in the
 * schema is `contracts_parent_annex_uniq`, which dedupes ANNEXES per cvc_cadru
 * parent and never fires for standalone types (live proof: 34 active oferte for
 * the same car + customer).
 *
 * The policy is per type on purpose. For an `oferta` a duplicate is often
 * legitimate — the same car is offered to several prospects, and the same
 * prospect gets a revised offer after negotiation — so the dealer is WARNED and
 * may continue. A sale contract is the opposite (a car is not sold twice) and
 * will hard-block; that entry is intentionally not enabled yet (user scope
 * 2026-07-25: „facem doar oferta acum").
 */

/** A document still in play — anything that was not called off. */
export const TERMINATED_STATUSES: ContractStatus[] = ['cancelled', 'reziliat'];

export const ACTIVE_STATUSES: ContractStatus[] = [
  'draft',
  'generated',
  'trimis',
  'signed',
] as const satisfies ContractStatus[];

export interface DuplicatePolicy {
  /**
   * `customer_car` — a duplicate means same client AND same car (revisions).
   * `car` — any active document of this type on the car counts (double sale).
   */
  scope: 'customer_car' | 'car';
  /**
   * `signed` — block only when the existing document is already signed
   * (re-offering something the client signed is a data-integrity problem).
   * `any` — block on any active document. `never` — warn only.
   */
  hardBlock: 'never' | 'signed' | 'any';
}

/** Types with an entry here get the check; every other type is unaffected. */
export const DUPLICATE_POLICIES: Record<string, DuplicatePolicy> = {
  oferta: { scope: 'customer_car', hardBlock: 'signed' },
};

export const getDuplicatePolicy = (documentType: string | undefined): DuplicatePolicy | null =>
  documentType ? (DUPLICATE_POLICIES[documentType] ?? null) : null;
