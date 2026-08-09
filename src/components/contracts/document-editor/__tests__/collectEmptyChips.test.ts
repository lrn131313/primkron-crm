import type { JSONContent } from '@tiptap/react';
import { describe, expect, it } from 'vitest';
import { collectEmptyChips } from '@/components/contracts/document-editor/collectEmptyChips';
import { freezeChips } from '@/components/contracts/document-editor/freezeChips';
import { FILL_IN_BLANK } from '@/lib/documentFieldMarkers';

// =============================================================================
// The completeness gate on „Marchează generat" (2026-07-25) is only trustworthy
// if it lists EXACTLY what freezeChips will bake into the document. These tests
// pin that equivalence, not the wording.
// =============================================================================

const chip = (table: string, field: string, label: string, frozenText: string | null = null) =>
  ({
    type: 'contractVariable',
    attrs: { sourceTable: table, sourceField: field, label, frozenText },
  }) as JSONContent;

const doc = (...content: JSONContent[]) => ({ type: 'doc', content }) as JSONContent;
const p = (...content: JSONContent[]) => ({ type: 'paragraph', content }) as JSONContent;

/** Resolves everything except the fields listed as empty. */
const resolverMissing =
  (...empty: string[]) =>
  (table: string, field: string): string | null =>
    empty.includes(`${table}.${field}`) ? null : `valoare(${table}.${field})`;

/** Every contractVariable node in a tree, in document order. */
function allChips(node: JSONContent, out: JSONContent[] = []): JSONContent[] {
  if (node.type === 'contractVariable') out.push(node);
  if (Array.isArray(node.content)) for (const c of node.content) allChips(c, out);
  return out;
}

describe('collectEmptyChips', () => {
  it('reports only the chips the resolver cannot resolve', () => {
    const tree = doc(
      p(chip('car', 'make', 'Marca'), chip('car', 'battery', 'Baterie')),
      p(chip('customer', 'cnp', 'CNP'))
    );

    expect(collectEmptyChips(tree, resolverMissing('car.battery', 'customer.cnp'))).toEqual([
      { sourceTable: 'car', sourceField: 'battery', label: 'Baterie' },
      { sourceTable: 'customer', sourceField: 'cnp', label: 'CNP' },
    ]);
  });

  it('returns nothing when the document is complete', () => {
    const tree = doc(p(chip('car', 'make', 'Marca')));
    expect(collectEmptyChips(tree, resolverMissing())).toEqual([]);
  });

  it('finds chips nested deep inside tables, not just top-level paragraphs', () => {
    const tree = doc({
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [p(chip('car', 'engine_serial', 'Serie motor'))] },
          ],
        },
      ],
    } as JSONContent);

    expect(collectEmptyChips(tree, resolverMissing('car.engine_serial'))).toHaveLength(1);
  });

  it('reports the same value bound twice ONCE — it is one thing to fix', () => {
    const tree = doc(
      p(chip('sale', 'sale_price', 'Preț')),
      p(chip('sale', 'sale_price', 'Preț de vânzare'))
    );

    const empty = collectEmptyChips(tree, resolverMissing('sale.sale_price'));
    expect(empty).toHaveLength(1);
    // First occurrence wins, so the label matches document order.
    expect(empty[0].label).toBe('Preț');
  });

  it('falls back to table.field when a chip carries no label', () => {
    const tree = doc(p(chip('car', 'battery', '')));
    expect(collectEmptyChips(tree, resolverMissing('car.battery'))[0].label).toBe('car.battery');
  });

  it('ignores an existing frozenText — a re-generate re-freezes from live data', () => {
    // freezeChips overwrites frozenText unconditionally, so a chip frozen with an
    // old value must still be reported when the live resolver returns nothing.
    const tree = doc(p(chip('car', 'battery', 'Baterie', 'LFP 55 kWh')));
    expect(collectEmptyChips(tree, resolverMissing('car.battery'))).toHaveLength(1);
  });

  it('reports EXACTLY the chips freezeChips writes a fill-in blank into', () => {
    // Marcajul s-a schimbat pe 9 aug 2026 („—" → „________", vezi `freezeChips`),
    // legătura verificată aici nu: poarta trebuie să raporteze exact ce se
    // îngheață, altfel dealerul semnează pentru ce n-a văzut.
    const tree = doc(
      p(chip('car', 'make', 'Marca'), chip('car', 'battery', 'Baterie')),
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [p(chip('car', 'engine_serial', 'Serie motor'))] },
              { type: 'tableCell', content: [p(chip('car', 'vin', 'VIN'))] },
            ],
          },
        ],
      } as JSONContent,
      p(chip('customer', 'cnp', 'CNP'), chip('car', 'battery', 'Baterie'))
    );
    const resolver = resolverMissing('car.battery', 'car.engine_serial', 'customer.cnp');

    const deCompletat = new Set(
      allChips(freezeChips(tree, resolver))
        .filter((c) => c.attrs?.frozenText === FILL_IN_BLANK)
        .map((c) => `${c.attrs?.sourceTable}.${c.attrs?.sourceField}`)
    );
    const reported = new Set(
      collectEmptyChips(tree, resolver).map((c) => `${c.sourceTable}.${c.sourceField}`)
    );

    // Control: dacă marcajul s-ar schimba iar fără să se schimbe şi testul,
    // mulţimea de mai sus ar fi goală şi egalitatea ar trece pe gol.
    expect(deCompletat.size).toBe(3);
    expect(reported).toEqual(deCompletat);
  });

  it('🟥 liniuţa nu se mai scrie nicăieri — ea afirma că lipseşte, nu că e de scris', () => {
    const tree = doc(p(chip('car', 'engine_serial', 'Serie motor')));
    const inghetat = allChips(freezeChips(tree, resolverMissing('car.engine_serial')));

    expect(inghetat[0].attrs?.frozenText).toBe(FILL_IN_BLANK);
    expect(inghetat[0].attrs?.frozenText).not.toBe('—');
  });
});

// =============================================================================
// Composed values (2026-07-25). `customer.party_identity` joins segments and
// drops the empty ones, so a missing CNP produced a NON-NULL, complete-looking
// buyer block — invisible to a null check. Required segments now print
// FILL_IN_BLANK, and the gate reports which part is blank.
// =============================================================================

describe('collectEmptyChips — composed values with blanks', () => {
  const composedResolver = (value: string) => () => value;

  it('reports a composed chip whose required part is blank, and names the part', () => {
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte (PF/PJ)')));
    const resolve = composedResolver(
      `Ion Popescu, CNP: ${FILL_IN_BLANK}, domiciliul: str. Lalelelor nr. 4, telefon: 0712`
    );

    expect(collectEmptyChips(tree, resolve)).toEqual([
      {
        sourceTable: 'customer',
        sourceField: 'party_identity',
        label: 'Identificare parte (PF/PJ)',
        missingParts: ['CNP'],
      },
    ]);
  });

  it('names every blank part, in order', () => {
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte')));
    const resolve = composedResolver(
      `SRL Test, CUI: RO123, Nr. Reg. Com.: ${FILL_IN_BLANK}, sediul: ${FILL_IN_BLANK}, reprezentată prin: Ana`
    );

    expect(collectEmptyChips(tree, resolve)[0].missingParts).toEqual(['Nr. Reg. Com.', 'sediul']);
  });

  it('reports a blank that is NOT adjacent to its label, as one part', () => {
    // „C.I.: seria ___ nr. ___" is one thing to fill in by hand, and neither blank
    // touches the colon — the first implementation's „label: ___" pattern saw
    // nothing here, so a buyer missing only their ID card slipped the gate.
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte')));
    const resolve = composedResolver(
      `Ion Popescu, CNP: 1234567890123, C.I.: seria ${FILL_IN_BLANK} nr. ${FILL_IN_BLANK}, domiciliul: str. X nr. 1`
    );

    expect(collectEmptyChips(tree, resolve)[0].missingParts).toEqual(['C.I.']);
  });

  it('reports an unlabelled blank even though it cannot name the part', () => {
    // Naming is best-effort; the blank itself is what decides. A composed value
    // must never be able to hide a blank by lacking a label for it.
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte')));
    const empty = collectEmptyChips(tree, composedResolver(`Ion Popescu, ${FILL_IN_BLANK}`));

    expect(empty).toHaveLength(1);
    expect(empty[0]).not.toHaveProperty('missingParts');
  });

  it('ignores the commas inside a composed address', () => {
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte')));
    const resolve = composedResolver(
      `SRL Test, CUI: RO123, Nr. Reg. Com.: ${FILL_IN_BLANK}, sediul: str. Lalelelor, nr. 4, bl. A2, Cluj-Napoca, jud. Cluj`
    );

    expect(collectEmptyChips(tree, resolve)[0].missingParts).toEqual(['Nr. Reg. Com.']);
  });

  it('stays silent when the composed value is fully filled', () => {
    const tree = doc(p(chip('customer', 'party_identity', 'Identificare parte')));
    const resolve = composedResolver('Ion Popescu, CNP: 1234567890123, domiciliul: str. X nr. 1');

    expect(collectEmptyChips(tree, resolve)).toEqual([]);
  });

  it('a plain empty chip carries no missingParts key at all', () => {
    const tree = doc(p(chip('car', 'battery', 'Baterie')));
    const empty = collectEmptyChips(tree, () => null);

    expect(empty[0]).not.toHaveProperty('missingParts');
  });
});
