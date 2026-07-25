import type { JSONContent } from '@tiptap/core';
import { generateHTML } from '@tiptap/html';
import { buildEditorExtensions } from './editorExtensions';

/**
 * The one place that states HOW `body_html` derives from `body_json`
 * (2026-07-25).
 *
 * `body_json` is the source of truth for a document's content, but the server
 * PDF renders EXCLUSIVELY from `body_html` (`api/generate-pdf.ts:70`) — and
 * `api/*` cannot import from `src/*`, so it has no way to serialize Tiptap JSON
 * itself. Every writer of `body_json` therefore owes a matching `body_html`.
 *
 * The editor gets this for free via `editor.getHTML()`. The sale→contract sync
 * did not: `apply_contract_sync` (SQL) rewrites `frozenText` inside `body_json`
 * and deliberately leaves `body_html` alone, on the assumption that „the editor
 * re-derives it on next open". That assumption does not hold — the sync only
 * targets `generated` / `trimis` / `signed`, and for those the editor is
 * read-only (`DocumentEditor.tsx`: `if (readOnly) return` guards both save
 * paths). So the printable form stayed stale forever, and the cached `pdf_url`
 * kept handing the client a PDF rendered from it.
 *
 * Uses the SAME extension set as the editor, which is the whole point: a node
 * type serialized by a different list would silently render differently than
 * what the agent saw on screen.
 */
export const deriveBodyHtml = (bodyJson: JSONContent): string =>
  generateHTML(bodyJson, buildEditorExtensions());
