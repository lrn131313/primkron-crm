import type { JSONContent } from '@tiptap/core';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import { DealerSignature } from './dealerSignatureNode';
import { FirstLineIndent } from './firstLineIndent';
import { ListMarker } from './listMarker';
import { PageBreak } from './pageBreakNode';
import { ParagraphRhythm } from './paragraphRhythm';
import { SignatureAnchor } from './signatureAnchorNode';
import { TextStyle } from './textStyleMark';
import { ContractVariable } from './variableNode';

/**
 * Minimal valid Tiptap document — the shared mount fallback when no
 * body_json / template row resolves (Task 16: replaces the deleted
 * PLACEHOLDER_TEMPLATE). Consumed by `DocumentEditor` and
 * `DocumentTemplateEditPage`.
 */
export const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

/**
 * Single source of truth for the document-editor extension set.
 *
 * Consumed by:
 *   * `DocumentEditor` (contract editing)
 *   * `DocumentTemplateEditPage` (per-dealership template editing)
 *   * the default-template seed script + any server-side
 *     `generateHTML` from `@tiptap/html` (body_html generation)
 *
 * All call sites MUST agree — a node type present in stored `body_json`
 * but missing from this list makes Tiptap throw on load.
 */
export const buildEditorExtensions = () => [
  StarterKit.configure({
    // Heading sizes are restricted to h1/h2/h3 — anything deeper
    // makes the doc look noisy.
    heading: { levels: [1, 2, 3] },
    // StarterKit (Tiptap v3) bundles TrailingNode, which appends an empty
    // paragraph whenever the doc ends in a non-paragraph. Our signature
    // carriers (dealerSignature / legacy signatureAnchor) are appended at the
    // doc end, so without this it dropped a blank paragraph after EACH one —
    // persisted in body_json → a blank line / orphan trailing page in the PDF,
    // one per signature (Bug 3 „rânduri goale", user 2026-06-30). `table` is
    // suppressed too: the oferta template now ENDS in the signatory-cols
    // table, and the auto-paragraph would print as a blank line (PDF gives
    // empty <p> a min-height). Typing below a final table still works via
    // StarterKit's Gapcursor + Enter.
    trailingNode: { notAfter: ['paragraph', 'dealerSignature', 'signatureAnchor', 'table'] },
  }),
  ContractVariable,
  PageBreak,
  SignatureAnchor,
  DealerSignature,
  // Paragraph/heading alignment — the partner drafts center every title
  // (and the offer's make/model line). Stored as a `textAlign` node attr,
  // serialized by generateHTML to an inline `text-align` style so the PDF
  // honors it too. Restricted to block text nodes; tables/lists keep flow.
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  // Aliniatul de primă linie. Se compune cu TextAlign de mai sus: un paragraf
  // justificat cu aliniat serializează „text-align: justify; text-indent: 1.27cm".
  FirstLineIndent,
  // Ritmul fiecărui paragraf: spațiu deasupra/dedesubt, interlinie, retragere.
  // Rețeta de bază a paginii e doar punctul de plecare — acordul GDPR își rupe
  // propria rețetă de ȘASE ori (59 din 110 paragrafe stau strânse la 1,8pt cu
  // interlinie 1,0), iar formularul național n-are NICIUN spațiu între
  // paragrafe, pe 97 din 101. Scrie doar ce diferă, deci documentele existente
  // rămân neatinse.
  ParagraphRhythm,
  // Semnul de la începutul rândurilor de listă. Anexa 1 și procesul-verbal
  // cer cerculețul GOL („o" în Courier New), acordul GDPR bulina PLINĂ
  // (\uf0b7 din Symbol). Tipăream bulina plină peste tot — dar reparația nu se
  // poate face global, fiindcă ar strica GDPR-ul.
  ListMarker,
  // Mărimea, culoarea, fontul și înălțimea unei bucăți de text. Fără ea toate
  // documentele ieșeau la 10 puncte, negru, Montserrat — iar formularul
  // național are ȘAPTE mărimi pe o singură foaie și e cules cu literă „cu
  // piciorușe". Serializează tot ca stil scris pe rând, deci trece prin
  // `body_html` fără să ceară nimic în CSS-ul PDF-ului.
  TextStyle,
  // Tables for legal templates (e.g. 4-column car spec table). Resizing
  // is intentionally off — column drag handles fight the fixed A4 paper
  // width and the PDF render ignores manual widths anyway.
  //
  // Extended with a passthrough `class` attribute so a specific table can opt
  // OUT of the editor's cell-border editing aid: the signatory block renders as
  // borderless aligned columns (`.signatory-cols`, see specBlocks.ts + the
  // editor className override). Every other table (the car-spec grid, data
  // tables in other doc types) keeps its editor borders. The class is harmless
  // in the preview/PDF — those render every table borderless already.
  Table.extend({
    addAttributes() {
      return {
        ...(this.parent?.() ?? {}),
        class: {
          default: null,
          parseHTML: (el) => el.getAttribute('class'),
          renderHTML: (attrs) => (attrs.class ? { class: attrs.class as string } : {}),
        },
      };
    },
  }).configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
];
