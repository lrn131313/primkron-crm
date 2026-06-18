import type { JSONContent } from '@tiptap/core';
import { generateHTML } from '@tiptap/html';
import { describe, expect, it } from 'vitest';
import { buildEditorExtensions, EMPTY_DOC } from '../editorExtensions';

/**
 * Task 11 — the extension list is shared between the live editor, the
 * template editor and the default-template seed script (which calls
 * `generateHTML` from `@tiptap/html` server-side). These tests pin that
 * contract: the table extensions are present and a document mixing the
 * custom nodes with a table serialises without throwing.
 */

const cell = (text: string): JSONContent => ({
  type: 'tableCell',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const TABLE_DOC: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Autoturismul ' },
        {
          type: 'contractVariable',
          attrs: { sourceTable: 'car', sourceField: 'make', label: 'Marcă', frozenText: null },
        },
      ],
    },
    {
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('Marcă'), cell('Model'), cell('An'), cell('VIN')] },
        {
          type: 'tableRow',
          content: [cell('Dacia'), cell('Logan'), cell('2020'), cell('UU1XXXXXXXXXXXXXX')],
        },
      ],
    },
    { type: 'signatureAnchor', attrs: { signer: 'customer' } },
  ],
};

describe('buildEditorExtensions', () => {
  it('includes the table extensions alongside the custom document nodes', () => {
    const names = buildEditorExtensions().map((extension) => extension.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'starterKit',
        'contractVariable',
        'pageBreak',
        'signatureAnchor',
        'dealerSignature',
        'table',
        'tableRow',
        'tableHeader',
        'tableCell',
      ])
    );
  });

  it('generateHTML renders a doc with table + chip + signature anchor', () => {
    const html = generateHTML(TABLE_DOC, buildEditorExtensions());

    expect(html).toContain('<table');
    expect(html).toContain('Dacia');
    // Chip serialisation: unfrozen chips fall back to their label.
    expect(html).toContain('data-contract-variable');
    expect(html).toContain('Marcă');
    expect(html).toContain('data-signature-anchor="customer"');
  });

  it('serialises a dealerSignature node to a data-dealer-signature placeholder (PDF hook)', () => {
    // The editor NodeView (DealerSignatureView) renders the resolved signature;
    // server-side generateHTML uses renderHTML → the placeholder the PDF
    // pipeline fills. `data-mode` carries the chosen mode ('default' resolves
    // to the dealer's signature_default_mode at render).
    const doc: JSONContent = {
      type: 'doc',
      content: [{ type: 'dealerSignature', attrs: { mode: 'default' } }],
    };
    const html = generateHTML(doc, buildEditorExtensions());
    expect(html).toContain('data-dealer-signature');
    expect(html).toContain('data-mode="default"');
  });
});

describe('EMPTY_DOC (Task 16 review nit)', () => {
  it('is the shared minimal Tiptap doc consumed by both editors', () => {
    // DocumentEditor + DocumentTemplateEditPage import THIS constant —
    // duplicated local copies drifted once already (review F1 ride-along).
    expect(EMPTY_DOC).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
  });

  it('serialises without throwing under the shared extension set', () => {
    const html = generateHTML(EMPTY_DOC, buildEditorExtensions());
    expect(html).toContain('<p');
  });
});
