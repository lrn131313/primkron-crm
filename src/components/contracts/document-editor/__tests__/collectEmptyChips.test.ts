import type { JSONContent } from '@tiptap/react';
import { describe, expect, it } from 'vitest';
import { collectEmptyChips } from '@/components/contracts/document-editor/collectEmptyChips';
import { freezeChips } from '@/components/contracts/document-editor/freezeChips';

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

  it('reports EXACTLY the chips freezeChips writes an em-dash into', () => {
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

    const dashed = new Set(
      allChips(freezeChips(tree, resolver))
        .filter((c) => c.attrs?.frozenText === '—')
        .map((c) => `${c.attrs?.sourceTable}.${c.attrs?.sourceField}`)
    );
    const reported = new Set(
      collectEmptyChips(tree, resolver).map((c) => `${c.sourceTable}.${c.sourceField}`)
    );

    expect(reported).toEqual(dashed);
  });
});
