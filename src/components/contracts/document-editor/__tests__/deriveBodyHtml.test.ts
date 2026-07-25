import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { deriveBodyHtml } from '@/components/contracts/document-editor/deriveBodyHtml';
import { freezeChips } from '@/components/contracts/document-editor/freezeChips';

// =============================================================================
// The sale→contract sync rewrites `frozenText` inside `body_json` server-side,
// then this module re-derives `body_html` — the ONLY thing the PDF renders from.
// These tests pin that the printable form actually carries the synced values,
// and that it matches what the editor itself would have produced.
// =============================================================================

const chip = (table: string, field: string, label: string, frozenText: string | null) =>
  ({
    type: 'contractVariable',
    attrs: { sourceTable: table, sourceField: field, label, frozenText },
  }) as JSONContent;

const priceDoc = (frozen: string | null): JSONContent => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Prețul total de vânzare este ' },
        chip('sale', 'sale_price', 'Preț', frozen),
      ],
    },
  ],
});

describe('deriveBodyHtml', () => {
  it('carries the synced frozen value into the HTML the PDF renders from', () => {
    // What `apply_contract_sync` does: same tree, new frozenText.
    const html = deriveBodyHtml(priceDoc('12.500 EUR'));

    expect(html).toContain('12.500 EUR');
    expect(html).toContain('Prețul total de vânzare este');
  });

  it('does not leak the pre-sync value', () => {
    const before = deriveBodyHtml(priceDoc('9.000 EUR'));
    const after = deriveBodyHtml(priceDoc('12.500 EUR'));

    expect(before).toContain('9.000 EUR');
    expect(after).not.toContain('9.000 EUR');
  });

  it('serializes a frozen chip to the same HTML as a freeze inside the editor', () => {
    // The sync path and the editor path must be indistinguishable in output —
    // otherwise a synced document would print differently than the agent saw.
    const frozenByEditor = freezeChips(priceDoc(null), () => '12.500 EUR');
    const frozenBySync = priceDoc('12.500 EUR');

    expect(deriveBodyHtml(frozenByEditor)).toBe(deriveBodyHtml(frozenBySync));
  });

  it('survives the node types real documents contain (table, page break, chip)', () => {
    // A node type missing from the extension list makes generateHTML throw, which
    // in the sync path would abort the refresh and leave a stale PDF behind.
    const tree: JSONContent = {
      type: 'doc',
      content: [
        { type: 'pageBreak' },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [chip('car', 'vin', 'VIN', 'WVW123')] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const html = deriveBodyHtml(tree);
    expect(html).toContain('WVW123');
    expect(html).toContain('<table');
  });
});
