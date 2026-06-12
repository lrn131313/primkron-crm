import { mergeAttributes, Node } from '@tiptap/core';

/**
 * D-U6 Slice 7 — `pageBreak` Tiptap block node.
 *
 * Why a node and not a CSS class on a paragraph: the dealer needs an
 * explicit insertable point that survives the JSON round-trip (so the
 * server-side PDF renderer can honour it via `page-break-after: always`).
 *
 * In the editor it shows as a dashed horizontal divider with the label
 * "Pagina nouă". In `body_html` it serialises to
 * `<div data-page-break="true" class="document-page-break"></div>` —
 * the same class name keys the PDF stylesheet (`api/pdf/templates/shared/_styles.css`)
 * to insert an actual page break.
 */

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: {
      insertPageBreak: () => ReturnType;
    };
  }
}

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-page-break': 'true',
        class: 'document-page-break',
      }),
    ];
  },

  addNodeView() {
    return ({ HTMLAttributes }) => {
      const dom = document.createElement('div');
      dom.setAttribute('data-page-break', 'true');
      dom.className = [
        'document-page-break',
        'my-4 flex items-center gap-3 select-none',
        'text-xs text-muted-foreground uppercase tracking-wider',
      ].join(' ');
      const lineLeft = document.createElement('span');
      lineLeft.className = 'flex-1 border-t border-dashed border-border';
      const label = document.createElement('span');
      // `page-break-pill`: hidden via a :has() rule when a pagination-guide
      // gap widget directly follows — two stacked boundary metaphors would
      // be confusing. The dashed line stays visible/selectable.
      label.className =
        'page-break-pill shrink-0 px-2 py-0.5 rounded-full border border-dashed border-border bg-muted/40';
      label.textContent = 'Pagina nouă';
      const lineRight = document.createElement('span');
      lineRight.className = 'flex-1 border-t border-dashed border-border';
      dom.appendChild(lineLeft);
      dom.appendChild(label);
      dom.appendChild(lineRight);
      // Spread renderHTML attributes back onto the dom (e.g. drag handles).
      for (const [key, value] of Object.entries(HTMLAttributes)) {
        if (key === 'class') continue;
        if (typeof value === 'string') dom.setAttribute(key, value);
      }
      return { dom };
    };
  },

  addCommands() {
    return {
      insertPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent({ type: this.name }).focus().run(),
    };
  },
});
