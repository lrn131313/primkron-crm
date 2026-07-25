/**
 * Propulsion classification for document fields that are STRUCTURALLY
 * inapplicable rather than merely missing (2026-07-25).
 *
 * A diesel has no traction battery; a pure EV has no cylinder capacity. Printing
 * „—" there says „we don't know", which is false — the answer is „the question
 * doesn't apply". The distinction matters because the two cases want opposite
 * treatment: „nu se aplică" can be stated on the document, while a genuinely
 * missing value must stay visible so the completeness gate can flag it before
 * generation (hiding it would ship an incomplete document that looks finished).
 *
 * `fuel_type` is FREE TEXT in the schema (`z.string().optional()`), and live data
 * carries the drift to prove it: „Diesel", „diesel", „Benzina", „Benzină",
 * „Hibrid" AND „Hybrid" all exist, though the form only offers
 * `FUEL_TYPES = ['Benzină','Diesel','Hybrid','Electric','Plug-in Hybrid','GPL']`.
 * So matching normalizes case and diacritics and accepts the Romanian spelling.
 *
 * Unknown or empty values classify as `unknown` and get NO claim made about
 * them — an unrecognized future value must never silently print „nu se aplică".
 */
import { normalize } from '@/lib/utils';

export type Propulsion = 'electric' | 'hybrid' | 'combustion' | 'unknown';

/** „Nu se aplică" — the wording used on documents, not „N/A" (jargon). */
export const NOT_APPLICABLE = 'Nu se aplică';

export function classifyPropulsion(fuelType: string | null | undefined): Propulsion {
  if (!fuelType) return 'unknown';
  // Reuses the app-wide normalizer (lowercase + strip diacritics) rather than a
  // second copy — it already has a tested contract with Postgres' unaccent.
  const value = normalize(fuelType).trim();
  if (!value) return 'unknown';

  // Order matters: „plug-in hybrid" contains neither „electric" nor a bare
  // „hybrid" token in every spelling, so hybrids are matched before the pure-EV
  // check to keep a PHEV out of the `electric` bucket.
  if (value.includes('hybrid') || value.includes('hibrid')) return 'hybrid';
  if (value.includes('electric')) return 'electric';
  if (
    value.includes('diesel') ||
    value.includes('benzin') ||
    value.includes('gpl') ||
    value.includes('gnc') ||
    value.includes('petrol') ||
    value.includes('gasoline')
  ) {
    return 'combustion';
  }
  return 'unknown';
}

/**
 * The predicates below answer „do I KNOW this field cannot apply?" — not „does it
 * apply?". The difference is the whole point: only a positive answer may print
 * „Nu se aplică" on a document. An unrecognized fuel type (`unknown`) answers
 * false everywhere, so an empty field stays a dash the completeness gate flags,
 * and the document never makes a claim we cannot back.
 *
 * A first draft of this used `hasTractionBattery()` and inverted it — which made
 * „Hidrogen" print „Nu se aplică" for the battery. Caught by its own test.
 */

/** Only a combustion car is known to have no traction battery. A hybrid HAS one. */
export const batteryIsInapplicable = (fuelType: string | null | undefined): boolean =>
  classifyPropulsion(fuelType) === 'combustion';

/** Only a pure EV is known to have no cylinders. A PHEV still has an engine. */
export const cylinderCapacityIsInapplicable = (fuelType: string | null | undefined): boolean =>
  classifyPropulsion(fuelType) === 'electric';
