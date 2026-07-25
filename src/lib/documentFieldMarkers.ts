/**
 * The vocabulary a generated document uses for data that isn't there
 * (2026-07-25). Three distinct meanings, three distinct marks — the point is
 * that a reader can tell them apart:
 *
 *   „Nu se aplică"  the car/party structurally cannot have this (a diesel has no
 *                   traction battery). A statement, not an omission.
 *   „________"      legally required, not in the CRM — printed as a blank to be
 *                   completed by hand at signing. ALSO the signal the
 *                   pre-generation gate looks for, so one constant drives both.
 *   „—"             everything else that resolved to nothing (freezeChips).
 *
 * Why the blank exists at all: composite chips like `customer.party_identity`
 * build the buyer block by joining segments and dropping the empty ones. A
 * missing CNP therefore VANISHED — the contract read „Ion Popescu, domiciliul:
 * …, telefon: …" and looked complete, while the party was legally unidentified.
 * Silence was the bug; a visible blank is the fix. Measured: the CNP is filled on
 * 49% of individuals, so roughly half of sale contracts were affected.
 *
 * The partner's own drafts use exactly this convention outside tables — label
 * kept, value empty („Cont IBAN: " for a PF buyer).
 */

export const NOT_APPLICABLE = 'Nu se aplică';

/** Underscores, not an empty string: a blank must be visible and writable on paper. */
export const FILL_IN_BLANK = '________';

/**
 * Labels of the segments left blank inside a composed value, e.g.
 * „Ion Popescu, CNP: ________, telefon: 07…" → ['CNP'].
 *
 * Derives the detail from the rendered text instead of duplicating the resolver's
 * knowledge of which segments exist — one source of truth.
 *
 * Works per segment — newline OR comma — rather than on a „label: ________"
 * pattern, because a blank is not always adjacent to its label: „C.I.: seria
 * ________ nr. ________" is ONE thing to fill in by hand, reported once as
 * „C.I.". Segments of a composed address („str. X, nr. 4, Oraș") carry no blank,
 * so they never appear. Newlines because `customer.party_identity` prints one
 * labelled line per field (the partner's layout); commas because other composed
 * values still join that way.
 *
 * BEST-EFFORT by design: naming the part is a nicety, so a segment whose label
 * can't be derived is skipped here — `hasFillInBlank` is what decides whether the
 * value counts as incomplete, and it never depends on this function succeeding.
 */
export function fillInBlankLabels(resolved: string): string[] {
  const labels: string[] = [];
  for (const segment of resolved.split(/[\n,]/)) {
    if (!segment.includes(FILL_IN_BLANK)) continue;
    const colon = segment.indexOf(':');
    const label = (
      colon > -1 ? segment.slice(0, colon) : segment.slice(0, segment.indexOf(FILL_IN_BLANK))
    ).trim();
    if (label && !labels.includes(label)) labels.push(label);
  }
  return labels;
}

/**
 * Whether a resolved value carries a hand-fill blank — i.e. it looks complete
 * (non-null) but isn't. This, not `fillInBlankLabels().length`, is what decides
 * incompleteness: the labels are a best-effort detail.
 */
export const hasFillInBlank = (resolved: string): boolean => resolved.includes(FILL_IN_BLANK);
