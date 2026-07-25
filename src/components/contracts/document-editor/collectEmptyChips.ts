import type { JSONContent } from '@tiptap/react';

export interface EmptyChip {
  sourceTable: string;
  sourceField: string;
  label: string;
}

/**
 * Lists the chips that `freezeChips` is about to freeze as „—" (2026-07-25).
 *
 * „Marchează generat" is the point of no return: the resolver's output is
 * written into `body_json` + `body_html`, and the server PDF prints that HTML
 * verbatim. Any field still empty at that moment becomes a literal em-dash on
 * the document the client receives — and the confirm dialog used to say nothing
 * about it. Measured on live data: „Serie Motor" is filled on 16% of cars, the
 * client CNP on 49% of individuals, so a typical document froze several dashes.
 *
 * DELIBERATELY mirrors `freezeChips`: same traversal, same resolver, and
 * `frozenText` is IGNORED for exactly the same reason freezeChips overwrites it
 * — a re-generate after „Editează din nou" re-freezes from live data. What this
 * function reports is therefore precisely what freezeChips will write (pinned by
 * a test), never an approximation of it.
 *
 * Pure. Deduplicates by `table.field`, keeping document order — the same value
 * bound twice (e.g. the price in two places) is one thing to fix, not two.
 */
export function collectEmptyChips(
  json: JSONContent,
  resolver: (sourceTable: string, sourceField: string) => string | null
): EmptyChip[] {
  const found: EmptyChip[] = [];
  const seen = new Set<string>();

  const walk = (node: JSONContent): void => {
    if (node.type === 'contractVariable') {
      const sourceTable = (node.attrs?.sourceTable as string | undefined) ?? '';
      const sourceField = (node.attrs?.sourceField as string | undefined) ?? '';
      if (resolver(sourceTable, sourceField) == null) {
        const key = `${sourceTable}.${sourceField}`;
        if (!seen.has(key)) {
          seen.add(key);
          found.push({
            sourceTable,
            sourceField,
            label: (node.attrs?.label as string | undefined) || key,
          });
        }
      }
      return;
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };

  walk(json);
  return found;
}
