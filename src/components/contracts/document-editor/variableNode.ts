import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { VariableChip } from './VariableChip';

/**
 * D-U6 Slice 4c/4d — `contractVariable` Tiptap node.
 *
 * An inline atom (no inner content, treated as a single character by
 * ProseMirror) that carries the source binding of a placeholder.
 *
 * Two display modes:
 *   * LIVE (status `draft`, `frozenText` null) — value is re-resolved at
 *     render time from `DocumentVariablesProvider`, so edits to the source
 *     row (customer / car / sale) flow through automatically.
 *   * FROZEN (`frozenText` set, applied on draft → generated transition) —
 *     the chip shows the snapshotted text. The `(sourceTable, sourceField)`
 *     pair is still preserved so Slice 5/6 can resolve back to the source
 *     for the bidirectional pop-up sync flow.
 *
 * HTML serialisation: `<span data-contract-variable data-source-table=...
 * data-source-field=... data-label=... data-frozen-text=...>{value}</span>`
 * — survives a round trip through `body_html` (PDF generator + read-only
 * previews).
 */

export type VariableSourceTable = 'customer' | 'car' | 'sale' | 'contract' | 'dealership' | 'agent';

export interface ContractVariableAttrs {
  sourceTable: VariableSourceTable;
  sourceField: string;
  label: string;
  /** If non-null, render this exact text instead of resolving live (post-generation freeze). */
  frozenText: string | null;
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
      frozenText: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-frozen-text'),
        renderHTML: (attributes) =>
          attributes.frozenText != null
            ? { 'data-frozen-text': String(attributes.frozenText) }
            : {},
      },
      /**
       * When true the chip renders bold — both in the editor (NodeView) and the
       * PDF (a `data-bold="true"` hook the PDF CSS targets). Lets a chip VALUE
       * be bold inside a bold line (the PDF chip reset forces `font-weight:
       * inherit`, so the surrounding `<strong>` runs don't reach the chip).
       */
      bold: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-bold') === 'true',
        renderHTML: (attributes) => (attributes.bold ? { 'data-bold': 'true' } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-contract-variable]' }];
  },

  renderHTML({ HTMLAttributes }) {
    // Static body_html serialisation (PDF generator, read-only previews):
    //   * frozen chips render their `data-frozen-text` value
    //   * unfrozen chips fall back to the label — unfrozen chips are only
    //     reachable on `draft`, where the live React node view paints over
    //     them anyway (the static HTML is just a defensive fallback).
    const frozen = HTMLAttributes['data-frozen-text'];
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-contract-variable': 'true',
        class:
          'inline whitespace-pre-line px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-900 ring-1 ring-amber-200 text-[0.95em] font-medium align-baseline',
      }),
      typeof frozen === 'string' && frozen.length > 0 ? frozen : HTMLAttributes['data-label'] || '',
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VariableChip);
  },
});
