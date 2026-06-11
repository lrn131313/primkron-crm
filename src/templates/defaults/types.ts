import type { JSONContent } from '@tiptap/core';

/**
 * A built-in document template, shipped as a GLOBAL row
 * (`dealership_id IS NULL`) in `dealership_document_templates`.
 *
 * Authored as Tiptap JSON in TS modules under `src/templates/defaults/`
 * and seeded via `scripts/seed-default-templates.ts`, which computes
 * `body_html` server-side with the SAME extension set as the live editor
 * (`buildEditorExtensions`).
 */
export interface DefaultTemplate {
  /** One of the 7 registry slugs (document_types reseed, 20260611120100). */
  documentType: string;
  /** Tiptap doc — chips as `contractVariable` nodes, anchors as `signatureAnchor` nodes. */
  body: JSONContent;
}
