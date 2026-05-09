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
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-signature-anchor': signer,
        class:
          'my-4 px-4 py-3 border-2 border-dashed border-amber-400 rounded-md text-center text-sm text-amber-900 font-medium bg-amber-50/50',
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
