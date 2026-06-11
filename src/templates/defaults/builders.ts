import type { JSONContent } from '@tiptap/core';

/**
 * Tiny builders for authoring default-template Tiptap bodies in TS.
 * Shared by all 7 templates (Tasks 13–14) — keep them dumb: no layout
 * logic, just node-shape sugar so the legal text stays readable.
 */

type Marks = NonNullable<JSONContent['marks']>;

/**
 * A `contractVariable` chip. `(sourceTable, sourceField)` MUST exist in
 * CHIP_CATALOG (`documentVariablesContext.tsx`) — enforced by
 * `__tests__/defaults.test.ts`. `frozenText` is intentionally omitted:
 * the node attribute defaults to null (live resolution).
 */
export const chip = (sourceTable: string, sourceField: string, label: string): JSONContent => ({
  type: 'contractVariable',
  attrs: { sourceTable, sourceField, label },
});

/** A paragraph node. */
export const p = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content });

/** A text node, with optional marks (see `bold`). */
export const text = (t: string, marks?: Marks): JSONContent => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});

/** Mark set for bold text: `text('Între:', bold)`. */
export const bold: Marks = [{ type: 'bold' }];
