import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SIGNATURE_PLACEMENT } from '../dealerSignatureNode';
import { buildEditorExtensions } from '../editorExtensions';

/**
 * Bug 3 („rânduri goale") — placing a dealer signature must NOT leave a trailing
 * empty paragraph in the doc (it's persisted in body_json → a blank line /
 * orphan trailing page in the PDF, one per signature).
 *
 * TWO parts, both pinned here:
 *  1. `insertDealerSignature` appends the carrier with a raw `tr.insert` (no
 *     trailing paragraph at the schema level) — also required so it can tag the
 *     transaction for the overlay's auto-select.
 *  2. The REAL culprit: StarterKit (Tiptap v3) bundles TrailingNode, whose
 *     appendTransaction adds an empty paragraph whenever the doc ends in a
 *     non-paragraph (the zero-height carrier). buildEditorExtensions configures
 *     `notAfter` to suppress it after the signature carriers. Verified live:
 *     after the config, inserting a signature grows the doc by exactly 1 block.
 */
describe('dealerSignature carrier insert — no trailing empty paragraph (Bug 3)', () => {
  const schema = getSchema(buildEditorExtensions());

  it('raw tr.insert appends the carrier as the LAST block (schema level)', () => {
    const doc = schema.nodeFromJSON({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'VÂNZĂTOR' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Gold Test SRL' }] },
      ],
    });
    const node = schema.nodes.dealerSignature.create({
      id: 'sig-1',
      mode: 'image',
      ...DEFAULT_SIGNATURE_PLACEMENT,
      lockAspect: true,
    });
    const tr = EditorState.create({ doc, schema }).tr.insert(doc.content.size, node);
    const blocks = (tr.doc.toJSON().content as { type: string }[]).map((b) => b.type);
    expect(blocks).toEqual(['paragraph', 'paragraph', 'dealerSignature']);
  });

  it('StarterKit TrailingNode is configured NOT to append after the signature carriers', () => {
    const starterKit = buildEditorExtensions().find((e) => e.name === 'starterKit');
    const notAfter = (starterKit?.options as { trailingNode?: { notAfter?: string[] } } | undefined)
      ?.trailingNode?.notAfter;
    // Without these, TrailingNode drops a blank paragraph after each carrier.
    expect(notAfter).toContain('dealerSignature');
    expect(notAfter).toContain('signatureAnchor');
    // …and after a doc-final table (the oferta template ends in the
    // signatory-cols table; the auto-paragraph prints as a blank line).
    expect(notAfter).toContain('table');
  });
});
