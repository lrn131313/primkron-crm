/**
 * Per-row annotations for the shared `CustomerCombobox` / `CarCombobox`
 * pickers (2026-07-25).
 *
 * Added so a picker can say WHY a row is a dead end before the dealer commits
 * to it („sa nu lasam omul sa se chinuie sa aleaga si abia dupa sa ii aratam
 * eroarea" — user). Both comboboxes have a CRITICAL blast radius (6 direct
 * consumers each: Deal, Sale, Task ×2, dealership settings, document wizard),
 * so this is ONE optional prop: absent → the pickers behave exactly as before.
 */
export interface ComboboxRowNote {
  /** Row cannot be selected — cmdk skips `disabled` items. */
  blocked?: boolean;
  /** Short reason/hint rendered on the row. Keep it to a few words. */
  note: string;
}

/** Keyed by row id (customer id / car id). */
export type ComboboxRowNotes = Map<string, ComboboxRowNote>;
