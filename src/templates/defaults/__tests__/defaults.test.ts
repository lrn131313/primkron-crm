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

      it('bakes no signature affordance — the dealer places their own', () => {
        // Slice 5 (2026-06-27): templates no longer bake the `signatureAnchor`
        // „✍ Semnătură Dealer/Client" lines (Documenso is dropped). The dealer
        // PLACES a free-floating `dealerSignature` via the SignaturePicker
        // before generating; the buyer signs the printed PDF in person (future:
        // in-platform link signing). So every template now ships with ZERO
        // baked signature affordances — previously only anexa_spec did.
        const anchors = collectNodes(template.body, 'signatureAnchor');
        const dealerSigs = collectNodes(template.body, 'dealerSignature');
        expect(anchors.length + dealerSigs.length).toBe(0);
      });

      it('renders through generateHTML without throwing', () => {
        const html = generateHTML(template.body, buildEditorExtensions());
        expect(html.length).toBeGreaterThan(0);
      });
    });
  }
});

/**
 * Aliniatul (2026-07-26). În draftul partenerului proza NEnumerotată începe
 * retrasă, clauzele numerotate nu — măsurat în OOXML: `w:ind w:firstLine="720"`
 * twips = 1.27cm, pe exact 4 paragrafe cu text din „Draft Contract Cadru".
 * Testul apără două lucruri deodată: că sunt exact acelea, și că atributul chiar
 * ajunge în HTML — un atribut de nod pe care nicio extensie nu-l serializează ar
 * arăta corect în JSON și n-ar face nimic pe hârtie.
 */
describe('aliniat — indentarea primei linii', () => {
  const cadru = DEFAULT_TEMPLATES.find((t) => t.documentType === 'cvc_cadru');

  it('contractul cadru indentează exact cele 4 paragrafe de proză din draft', () => {
    if (!cadru) throw new Error('șablonul cvc_cadru lipsește din DEFAULT_TEMPLATES');
    const indented = collectNodes(cadru.body, 'paragraph').filter(
      (n) => n.attrs?.firstLineIndent === true
    );
    expect(indented).toHaveLength(4);

    const inceputuri = indented.map((n) => String(n.content?.[0]?.text ?? '').slice(0, 28));
    expect(inceputuri).toEqual([
      'În ziua, luna și anul mențio',
      'Vânzătorul este o societate ',
      'Vânzătorul declară că este p',
      'Obiectul contractului constă',
    ]);
  });

  it('aliniatul ajunge în HTML, compus cu alinierea, nu în locul ei', () => {
    if (!cadru) throw new Error('șablonul cvc_cadru lipsește din DEFAULT_TEMPLATES');
    const html = generateHTML(cadru.body, buildEditorExtensions());
    const cuAliniat = html.match(/<p[^>]*text-indent[^>]*>/g) ?? [];
    expect(cuAliniat).toHaveLength(4);
    // Ambele proprietăți pe același paragraf — `mergeAttributes` le concatenează.
    for (const tag of cuAliniat) {
      expect(tag).toContain('text-align: justify');
      expect(tag).toContain('text-indent: 1.27cm');
    }
  });

  it('clauzele numerotate NU sunt indentate — draftul le lasă la margine', () => {
    if (!cadru) throw new Error('șablonul cvc_cadru lipsește din DEFAULT_TEMPLATES');
    const numerotate = collectNodes(cadru.body, 'paragraph').filter((n) =>
      /^\d+\.\d+\.?\s/.test(String(n.content?.[0]?.text ?? ''))
    );
    expect(numerotate.length).toBeGreaterThan(20);
    for (const n of numerotate) {
      expect(n.attrs?.firstLineIndent ?? false).toBe(false);
    }
  });
});
