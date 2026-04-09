import { describe, expect, test } from 'vitest';
import { normalize } from '@/lib/utils';

/**
 * Contract test: client `normalize()` MUST match Postgres
 * `lower(immutable_unaccent(x))` for every input used by combobox searches.
 *
 * Phase 8 introduces generated `*_search` columns on `cars` and `customers`:
 *
 *   ALTER TABLE customers ADD COLUMN last_name_search text
 *     GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(last_name, '')))) STORED;
 *
 * The client pre-normalizes the search term and queries with
 *   `.ilike('last_name_search', '%normalized%')`.
 *
 * If this function drifts from the server-side expression, the combobox
 * silently returns 0 results for inputs that contain (or lack) diacritics.
 * To re-verify the contract after any change to either side:
 *
 *   Postgres:
 *     SELECT lower(immutable_unaccent('Mureș'))      = 'mures';     -- expect t
 *     SELECT lower(immutable_unaccent('Pătrașcu'))   = 'patrascu';  -- expect t
 *     SELECT lower(immutable_unaccent('Ștefan Călin')) = 'stefan calin';
 *
 *   Client:
 *     npx vitest run normalize-contract
 *
 * Scope note: Our `normalize()` uses JS `NFD + strip combining marks`, which
 * diverges from `unaccent` on a few non-Latin-1 edge cases (e.g. German `ß`,
 * French `œ`). That is intentional — the CRM is Romanian-first. Do NOT add
 * cases to this test for those characters; if a real customer shows up with
 * a non-Romanian diacritic we can't handle, switch to a library-based
 * normalizer that matches `unaccent` rules exactly.
 */
describe('normalize() ↔ PG lower(immutable_unaccent(x)) contract', () => {
  const ROMANIAN_PAIRS: Array<[string, string]> = [
    // --- Modern Romanian diacritics (Unicode comma-below, U+0219 / U+021B) ---
    ['mureș', 'mures'],
    ['ștefan', 'stefan'],
    ['răzvan', 'razvan'],
    ['călin', 'calin'],
    ['cătălin', 'catalin'],
    ['îngrijitor', 'ingrijitor'],
    ['pătrașcu', 'patrascu'],
    ['găină', 'gaina'],
    ['mureșan', 'muresan'],
    // Uppercase should lowercase AND strip
    ['MUREȘ', 'mures'],
    ['Mureș', 'mures'],
    ['Pătrașcu', 'patrascu'],
    ['Ștefan', 'stefan'],
    ['CĂTĂLIN', 'catalin'],
    // Mixed text (firme, addresses)
    ['S.C. Țuțurigă S.R.L.', 's.c. tuturiga s.r.l.'],
    ['Mureșan & Fiii', 'muresan & fiii'],
    ['Ion Ionescu — București', 'ion ionescu — bucuresti'],

    // --- Legacy Romanian diacritics (cedilla variants, Turkish codepoints) ---
    // Older Windows/mail clients still produce these. ş (U+015F) and ţ (U+0163)
    // must normalize identically to their modern counterparts ș/ț. Verified live
    // against PG lower(immutable_unaccent(x)) during Phase 8 review — both client
    // and server strip combining cedilla (U+0327) via NFD decomposition.
    ['Mureş', 'mures'],       // s-cedilla U+015F
    ['mureş', 'mures'],
    ['Gheorghiţă', 'gheorghita'], // mixed: t-cedilla U+0163 + a-breve
    ['ţuţurigă', 'tuturiga'],
    ['cătălinescu', 'catalinescu'],

    // --- Non-Romanian edge case: Turkish dotted I (U+0130) ---
    // Lower-cases to 'i' via JS .toLowerCase() per Unicode default casing.
    // PG unaccent also normalizes to 'i'. Documented here because it's the
    // canonical edge case reviewers cite when questioning normalize contracts.
    ['İSTANBUL', 'istanbul'],

    // --- Already-ASCII should pass through unchanged (lowercased) ---
    ['ionescu', 'ionescu'],
    ['Dacia Sandero', 'dacia sandero'],
    ['BMW Seria 3 320d', 'bmw seria 3 320d'],
    // Empty + whitespace
    ['', ''],
    ['   ', '   '],
    // Numbers + punctuation survive
    ['1234ABC-xyz', '1234abc-xyz'],
  ];

  test.each(ROMANIAN_PAIRS)('normalize(%j) === %j', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  // Idempotence: normalize(normalize(x)) === normalize(x)
  test('is idempotent', () => {
    for (const [input] of ROMANIAN_PAIRS) {
      const once = normalize(input);
      const twice = normalize(once);
      expect(twice).toBe(once);
    }
  });
});
