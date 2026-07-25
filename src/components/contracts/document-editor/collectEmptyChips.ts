import type { JSONContent } from '@tiptap/react';
import { fillInBlankLabels, hasFillInBlank } from '@/lib/documentFieldMarkers';

export interface EmptyChip {
  sourceTable: string;
  sourceField: string;
  label: string;
  /**
   * Which parts of a COMPOSED value are blank, e.g. ['CNP', 'domiciliul'] for
   * `customer.party_identity`. Empty for a chip that resolved to nothing at all.
   */
  missingParts?: string[];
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
 * Reports BOTH kinds of incompleteness: a chip that resolves to nothing (frozen
 * as „—"), and a composed chip whose required parts are blank (`FILL_IN_BLANK`) —
 * `customer.party_identity` returns a non-null string while quietly missing the
 * buyer's CNP, so a null check alone would have declared it fine.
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
      const resolved = resolver(sourceTable, sourceField);
      // Two ways a chip is incomplete: it resolved to nothing (→ frozen as „—"),
      // or it resolved to a COMPOSED value with required parts left blank. The
      // second used to be invisible here — `customer.party_identity` returns a
      // perfectly non-null string while quietly missing the buyer's CNP.
      //
      // The PRESENCE of a blank decides, not the label extraction: naming the
      // parts is best-effort, so a segment whose label can't be derived must
      // still trip the gate rather than slip through unreported.
      if (resolved == null || hasFillInBlank(resolved)) {
        const key = `${sourceTable}.${sourceField}`;
        if (!seen.has(key)) {
          seen.add(key);
          const missingParts = resolved == null ? [] : fillInBlankLabels(resolved);
          found.push({
            sourceTable,
            sourceField,
            label: (node.attrs?.label as string | undefined) || key,
            ...(missingParts.length > 0 ? { missingParts } : {}),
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
