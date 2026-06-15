/**
 * EUR→RON lei conversion for contracts. Car prices are EUR-canonical;
 * the national form (`cvc_national`) legally requires the lei amount.
 * The rate is chosen per-contract (BNR feed / BNR+1% / manual) and
 * snapshotted into `contracts.lei_rate_used` at "Marchează generat".
 */
export type LeiRateMode = 'bnr' | 'bnr_plus1' | 'manual';

/**
 * Resolve the effective EUR→RON rate for the chosen mode.
 * Returns null when the rate cannot be determined (no BNR feed for
 * bnr/bnr_plus1, or no positive manual rate) — callers then leave the
 * lei chips unresolved rather than emit a wrong legal amount.
 */
export function effectiveLeiRate(params: {
  mode: LeiRateMode;
  bnrRate: number | null;
  manualRate: number | null;
}): number | null {
  switch (params.mode) {
    case 'manual':
      return params.manualRate != null && params.manualRate > 0 ? params.manualRate : null;
    case 'bnr_plus1':
      return params.bnrRate != null ? params.bnrRate * 1.01 : null;
    default:
      return params.bnrRate;
  }
}

/** Whole-lei amount for a EUR value at a given rate (matches the existing Math.round rule). */
export function leiFromEur(eur: number, rate: number): number {
  return Math.round(eur * rate);
}
