import type { JSONContent } from '@tiptap/react';

/**
 * D-U6 Slice 4d — chip freezing on draft → generated.
 *
 * Walks the editor's JSON tree and stamps every `contractVariable` node
 * with a `frozenText` attribute equal to the resolver's current output.
 * After this runs:
 *   * `<VariableChip>` reads `frozenText` and stops calling the live
 *     resolver — so later edits to the source customer/car/sale row no
 *     longer leak into the document.
 *   * The `(sourceTable, sourceField)` binding is preserved so Slice 5/6
 *     can drive the bidirectional Sale ↔ Contract sync popup.
 *
 * Pure function — never mutates input. Returns a new tree.
 *
 * Resolver returns `null` for unbound / missing data; we fall back to an
 * em-dash so the frozen text is never empty (which would make the chip
 * collapse to a 0-width inline atom and confuse cursor placement in
 * ProseMirror).
 */
export function freezeChips(
  json: JSONContent,
  resolver: (sourceTable: string, sourceField: string) => string | null
): JSONContent {
  if (json.type === 'contractVariable') {
    const sourceTable = (json.attrs?.sourceTable as string | undefined) ?? '';
    const sourceField = (json.attrs?.sourceField as string | undefined) ?? '';
    const resolved = resolver(sourceTable, sourceField);
    return {
      ...json,
      attrs: {
        ...json.attrs,
        frozenText: resolved ?? '—',
      },
    };
  }

  if (Array.isArray(json.content) && json.content.length > 0) {
    return {
      ...json,
      content: json.content.map((child) => freezeChips(child, resolver)),
    };
  }

  return json;
}
