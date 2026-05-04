import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { VariableChip } from './VariableChip';

/**
 * D-U6 Slice 4c — `contractVariable` Tiptap node.
 *
 * An inline atom (no inner content, treated as a single character by
 * ProseMirror) that carries the source binding of a placeholder. The
 * displayed value is resolved at render time from the live contract data,
 * so editing customer/car/sale rows in their own forms is reflected in
 * the document on `draft`. Slice 4d will "freeze" these chips by replacing
 * them with literal text on `draft → generated`.
 *
 * HTML serialisation: `<span data-contract-variable data-source-table=...
 * data-source-field=... data-label=...>{label}</span>` — survives a round
 * trip through `body_html` (PDF generator + read-only previews).
 */

export type VariableSourceTable = 'customer' | 'car' | 'sale' | 'contract';

export interface ContractVariableAttrs {
  sourceTable: VariableSourceTable;
  sourceField: string;
  label: string;
}

export const ContractVariable = Node.create({
  name: 'contractVariable',

  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      sourceTable: {
        default: 'customer',
        parseHTML: (element) =>
          (element.getAttribute('data-source-table') as VariableSourceTable) || 'customer',
        renderHTML: (attributes) => ({ 'data-source-table': attributes.sourceTable }),
      },
      sourceField: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-source-field') ?? '',
        renderHTML: (attributes) => ({ 'data-source-field': attributes.sourceField }),
      },
      label: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-label') ?? '',
        renderHTML: (attributes) => ({ 'data-label': attributes.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-contract-variable]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-contract-variable': 'true',
        class:
          'inline-flex items-center px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-900 ring-1 ring-amber-200 text-[0.95em] font-medium align-baseline',
      }),
      // Fallback static label for read-only HTML rendering (PDF, preview).
      // The React node view (below) renders the live-resolved value when the
      // editor is mounted.
      HTMLAttributes['data-label'] || '',
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VariableChip);
  },
});
