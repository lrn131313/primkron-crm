import type { JSONContent } from '@tiptap/core';
import { generateHTML } from '@tiptap/html';
import { describe, expect, it } from 'vitest';
import { CHIP_CATALOG } from '@/components/contracts/document-editor/documentVariablesContext';
import { buildEditorExtensions } from '@/components/contracts/document-editor/editorExtensions';
import { DEFAULT_TEMPLATES } from '../index';

/**
 * Task 12 — validity gates for the built-in default templates.
 *
 * The templates are hand-transcribed from the partner's legal documents,
 * so the most likely bug is a typo'd chip binding. Every `contractVariable`
 * node must resolve against CHIP_CATALOG (the picker/resolver source of
 * truth) and every body must serialise through the SAME `generateHTML`
 * pipeline the seed script uses.
 */

/** The 7 registry slugs — document_types reseed, migration 20260611120100. */
const REGISTRY_SLUGS = [
  'oferta',
  'cvc_cadru',
  'anexa_spec',
  'gdpr',
  'pvr',
  'cvc_national',
  'test_drive',
];

/** Depth-first collect of every node of a given type in a Tiptap JSON tree. */
function collectNodes(node: JSONContent, type: string): JSONContent[] {
  const hits: JSONContent[] = node.type === type ? [node] : [];
  for (const child of node.content ?? []) {
    hits.push(...collectNodes(child, type));
  }
  return hits;
}

const VALID_CHIP_KEYS = new Set(
  CHIP_CATALOG.map((entry) => `${entry.sourceTable}.${entry.sourceField}`)
);

describe('DEFAULT_TEMPLATES', () => {
  it('registers all 7 default templates (Tasks 13–14 complete)', () => {
    expect(DEFAULT_TEMPLATES).toHaveLength(7);
  });

  it('documentType values are unique and belong to the 7 registry slugs', () => {
    const types = DEFAULT_TEMPLATES.map((t) => t.documentType);
    expect(new Set(types).size).toBe(types.length);
    for (const t of types) {
      expect(REGISTRY_SLUGS).toContain(t);
    }
  });

  for (const template of DEFAULT_TEMPLATES) {
    describe(template.documentType, () => {
      it('binds every contractVariable chip to a CHIP_CATALOG entry', () => {
        const chips = collectNodes(template.body, 'contractVariable');
        expect(chips.length).toBeGreaterThan(0);
        for (const chip of chips) {
          const key = `${chip.attrs?.sourceTable}.${chip.attrs?.sourceField}`;
          expect(VALID_CHIP_KEYS.has(key), `unknown chip binding: ${key}`).toBe(true);
        }
      });

      it('has the expected signature affordance for its type', () => {
        // signatureAnchor = Documenso e-sign placeholder (dealer/customer).
        // dealerSignature = the dealer's RENDERED inline signature (#5).
        const anchors = collectNodes(template.body, 'signatureAnchor');
        const dealerSigs = collectNodes(template.body, 'dealerSignature');
        if (template.documentType === 'anexa_spec') {
          // anexa_spec ships WITHOUT a baked signature (user 2026-06-17): the
          // dealer PLACES their own via the SignaturePicker before generating;
          // the buyer signs the sent PDF manually. So zero affordances here.
          expect(anchors.length + dealerSigs.length).toBe(0);
        } else {
          expect(anchors.length + dealerSigs.length).toBeGreaterThanOrEqual(1);
        }
        for (const anchor of anchors) {
          expect(['dealer', 'customer']).toContain(anchor.attrs?.signer);
        }
        for (const sig of dealerSigs) {
          expect(['default', 'image', 'typed', 'drawn']).toContain(sig.attrs?.mode);
        }
      });

      it('renders through generateHTML without throwing', () => {
        const html = generateHTML(template.body, buildEditorExtensions());
        expect(html.length).toBeGreaterThan(0);
      });
    });
  }
});
