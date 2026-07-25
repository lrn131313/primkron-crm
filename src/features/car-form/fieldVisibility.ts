import { batteryIsInapplicable, cylinderCapacityIsInapplicable } from '@/lib/propulsion';

/**
 * Which technical fields the chosen propulsion makes worth asking about
 * (2026-07-25).
 *
 * The form asked every car for a traction battery, including diesels. Result on
 * live data: `battery` is filled on 0 of 73 cars — the field was noise everyone
 * skipped, and the documents then printed a dash for it. Fixing the document
 * side ([[lib/documentFieldMarkers]] prints „Nu se aplică") treats the symptom;
 * this stops asking the impossible question in the first place.
 *
 * Two rules, and the second one is the important one:
 *
 *   1. Hide a field only when the propulsion makes it IMPOSSIBLE — never merely
 *      unlikely. An unrecognized `fuel_type` (the column is free text) keeps
 *      every field visible, because a hidden field is an unanswerable question.
 *   2. NEVER hide a field that already holds a value. Otherwise editing a car
 *      whose fuel type was mistyped would strand data the agent cannot see, and
 *      the save would silently carry it. Visible-and-clearable beats hidden.
 */

const hasText = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim().length > 0;

/** „Baterie" — a combustion car has no traction battery; a hybrid does. */
export const showBatteryField = (
  fuelType: string | null | undefined,
  currentValue: string | null | undefined
): boolean => !batteryIsInapplicable(fuelType) || hasText(currentValue);

/** „Capacitate (cmc)" — only a pure EV has no cylinders; a PHEV still does. */
export const showEngineCapacityField = (
  fuelType: string | null | undefined,
  currentValue: number | null | undefined
): boolean => !cylinderCapacityIsInapplicable(fuelType) || currentValue != null;
