import { mergeAttributes, Node } from '@tiptap/core';

/**
 * T2.2 — `signatureAnchor` Tiptap node.
 *
 * A block-level atom that marks where a signature belongs. Two signers
 * supported:
 *   - `dealer`   — vendor-side (the dealership owner / agent)
 *   - `customer` — buyer-side (the contract's customer)
 *
 * Multiple anchors per signer = multiple signature locations (e.g.,
 * one on each page or one per article).
 *
 * Renders as an amber dashed-border block both in the editor and in the
 * generated PDF body_html. Documenso's signature widget overlays at sign
 * time — the box is just a visual placeholder.
 *
 * v1 placement strategy: anchor positions are NOT yet parsed back from
 * the rendered PDF. Documenso fields default-position on the last page
 * (DEFAULT_SIGNATURE_FIELD). v2 follow-up — parse PDF text positions
 * (pdfjs-dist or pdf-lib) and feed precise pageX/pageY to Documenso.
 */

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    signatureAnchor: {
      insertSignatureAnchor: (signer: 'dealer' | 'customer') => ReturnType;
    };
  }
}

export type SignatureSigner = 'dealer' | 'customer';

export const SignatureAnchor = Node.create({
  name: 'signatureAnchor',

  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      signer: {
        default: 'dealer' as SignatureSigner,
        parseHTML: (el) => (el.getAttribute('data-signer') as SignatureSigner) ?? 'dealer',
        renderHTML: (attributes) => ({ 'data-signer': attributes.signer }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-signature-anchor]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const signer = (HTMLAttributes['data-signer'] as SignatureSigner) || 'dealer';
    const label = signer === 'customer' ? 'Semnătură Client' : 'Semnătură Dealer';
    // Neutral visual: a signing space (margin-top) above a line (border-top)
    // with the label below. Block by default → a LONE anchor (e.g. GDPR's
    // separate client/operator sections) is full width. Two CONSECUTIVE
    // anchors (dealer + customer in the contract templates) are placed side
    // by side — seller LEFT, buyer RIGHT — by the consecutive-pair rule in
    // index.css (editor) and template-engine.ts print CSS (PDF). Tailwind
    // classes don't apply in the PDF, hence the parallel print-CSS rule.
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-signature-anchor': signer,
        class:
          'mt-10 pt-1.5 border-t border-amber-400 text-center text-xs font-medium text-amber-800',
      }),
      `✍️ ${label}`,
    ];
  },

  addCommands() {
    return {
      insertSignatureAnchor:
        (signer: SignatureSigner) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { signer },
          }),
    };
  },
});
