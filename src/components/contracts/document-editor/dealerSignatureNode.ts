import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { DealerSignatureNodeView } from './DealerSignatureNodeView';

/**
 * `dealerSignature` — the dealer's RENDERED inline signature (#5 Phase 2).
 *
 * Distinct from `signatureAnchor` (the amber Documenso e-sign placeholder):
 * this node renders the dealer's ACTUAL configured signature — image, typed
 * (handwriting font), or drawn — resolved from `dealership_settings` by mode.
 * The dealer configures the 3 modes in Settings (SignaturePanel); in the
 * document they only PLACE which mode to show (content is edited only in
 * Settings, per the user spec).
 *
 * ARCHITECTURE — anchored, in-flow (NOT a free-floating absolute overlay).
 * The editor body is ONE continuous legal-artifact flow with VIEW-ONLY
 * pagination widgets (paginationGuide.ts: "nothing here may ever reach
 * getJSON()/getHTML()"). A `position:absolute` overlay would be anchored to a
 * growing flow (coords drift as content changes) and its Puppeteer-PDF parity
 * is empirically fragile. So this node sits in the flow exactly where the
 * seller signs — under the VÂNZĂTOR name — and reuses the existing
 * consecutive-anchor side-by-side rule (seller LEFT / buyer RIGHT) shared by
 * the editor (index.css) and the PDF (template-engine print CSS). It
 * serializes cleanly via getJSON()/getHTML() and the PDF renders it in-flow.
 *
 * A future "drag-resize anywhere" enhancement would add positioning attrs +
 * an absolute layer; the node/content-resolution/picker/PDF-embedding built
 * here are reused either way.
 *
 * `mode` selects which configured signature to render. The NodeView
 * (DealerSignatureView) resolves the content from the dealership-settings
 * context; renderHTML emits a `data-dealer-signature` placeholder div that the
 * PDF pipeline (fetchContractData + template-engine) fills with the resolved
 * image/typed/drawn content.
 */

/**
 * `default` resolves to the dealer's `signature_default_mode` at render time —
 * the GLOBAL template (dealership_id NULL) uses it so it works for any
 * dealer's configured default. The manual picker places a specific mode.
 */
export type DealerSignatureMode = 'default' | 'image' | 'typed' | 'drawn';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    dealerSignature: {
      insertDealerSignature: (mode: DealerSignatureMode) => ReturnType;
    };
  }
}

export const DealerSignature = Node.create({
  name: 'dealerSignature',

  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      mode: {
        default: 'default' as DealerSignatureMode,
        parseHTML: (el) => (el.getAttribute('data-mode') as DealerSignatureMode) ?? 'default',
        renderHTML: (attributes) => ({ 'data-mode': attributes.mode }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-dealer-signature]' }];
  },

  /**
   * body_html / PDF serialization. Emits a placeholder the PDF pipeline fills
   * (P3): the dealer name line + a signing rule, mirroring the seller side of
   * the `signatureAnchor` visual so a NOT-yet-resolved render still reads as a
   * signature block. `data-dealer-signature` + `data-mode` are the hooks the
   * PDF template engine keys on to inject the resolved signature content.
   */
  renderHTML({ HTMLAttributes }) {
    const mode = (HTMLAttributes['data-mode'] as DealerSignatureMode) || 'default';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-dealer-signature': mode,
        class:
          'mt-10 pt-1.5 border-t border-border text-center text-xs font-medium text-foreground',
      }),
      'Semnătură Vânzător',
    ];
  },

  addNodeView() {
    // Lazy (DealerSignatureNodeView) so the browser-only view — and its
    // transitive Supabase/import.meta.env deps — never enter the seed script's
    // import graph under tsx. addNodeView runs only in the browser editor.
    return ReactNodeViewRenderer(DealerSignatureNodeView);
  },

  addCommands() {
    return {
      insertDealerSignature:
        (mode: DealerSignatureMode) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { mode },
          }),
    };
  },
});
