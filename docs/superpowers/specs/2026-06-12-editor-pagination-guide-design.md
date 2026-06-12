# Editor pagination guide — design spec (2026-06-12)

**Goal (user, verbatim):** „din editor sa poti edita toate paginile nu doar una, sa le vezi numerotate (doar ca ghidaj, pe contract nu va aparea numerotarea)".

**Diagnosis behind the request:** the document editor renders the whole body on ONE stretching A4-styled sheet (`min-h-[297mm] max-w-[210mm] p-[20mm]`). Everything is already editable, but with no page boundaries the user perceived „only one page". Deliverable: a Word-like paginated VIEW — visually distinct pages with guide-only numbering — without touching the document model.

## Hard constraints

1. **Zero document mutation.** `contracts.body_json`/`body_html` are legal artifacts (chip freeze at „Marchează generat", server-side PDF render, Documenso anchors). Pagination must live entirely in the view layer — nothing pagination-related may appear in `getJSON()`/`getHTML()` output.
2. **Guide-only numbering.** Page labels are screen furniture; the PDF keeps its own „Pagina X din Y" chrome (unchanged).
3. Both editor surfaces get it: `DocumentEditor` (contracts) + `DocumentTemplateEditPage` (template editing).
4. `buildEditorExtensions()` stays pagination-free — it is shared with the seed script and server-side `generateHTML`; the pagination extension is appended only at the two browser mount sites.
5. UI text Romanian. Works in read-only statuses too (generated/signed…), under the watermark.

## Rejected alternatives

- **Official Tiptap Pages** — paid Pro package (subscription + private npm registry). Not available on this project; also adds ConvertKit/PagesTableKit coupling.
- **Schema-mutating OSS extensions** (`tiptap-extension-pagination` PageNode/BodyNode model, `adalat-ai-tech/tiptap-pages` PageDocument) — restructure the document into page nodes → contaminate `body_json`, break the freeze walk, the PDF renderer, and the seeded templates. Architecturally disqualified.
- **Fixed-interval overlay ruler** (lines drawn every 245mm over the content) — cheap but lines cut straight through paragraphs; doesn't read as „pages".

## Chosen approach — custom ProseMirror decoration plugin (`PaginationGuide`)

A Tiptap extension (no schema, no commands) whose ProseMirror plugin measures the rendered top-level blocks and inserts **widget decorations** — visual page gaps — between blocks, so no block ever straddles a page edge. Decorations are never serialized, so constraint 1 holds by construction.

### Pagination algorithm (pure, unit-testable)

`computePageBreaks(blocks: {height: number; forcesBreak: boolean}[], pageHeight: number): {breakIndices: number[]; pageOfBlock: number[]; total: number}`

- Walk top-level blocks in order, accumulating `used` height (offsetHeight + vertical margins).
- Block would overflow (`used > 0 && used + h > pageHeight`) → emit break BEFORE it, `used = h`.
- Explicit `pageBreak` node (`forcesBreak`) → emit break AFTER it (its divider stays at the bottom of the finished page), `used = 0`.
- Oversized block (`h > pageHeight`, e.g. a giant table): starts its own page and is NOT split (guide semantics); `used = h % pageHeight` afterwards. Documented approximation.

### Measurement & loop safety

- Measure ONLY content blocks (`view.nodeDOM(pos)` per top-level child; skip our own widgets via `data-pagination-guide`). Widget heights are excluded from inputs → recompute is idempotent → fixpoint after one pass (avoids the infinite-layout-loop failure mode the Tiptap Pages docs warn about).
- Recompute: debounced ~150ms after doc updates; on `window` resize; once after `document.fonts.ready`. Skip dispatch when the computed break list is unchanged (prevents update→recompute loops).
- `PAGE_CONTENT_HEIGHT_MM = 245` (A4 297 − PDF chrome margins 28 top + 24 bottom; px via `mm × 96/25.4`). Known approximations, acceptable for a guide: editor content width is 170mm vs PDF 180mm; chromeless `cvc_national` prints with 257mm usable height; editor typography ≈ but ≠ print CSS. The label copy says „ghidaj".

### Visuals

- Widget: full-width non-editable strip — bottom edge of the finished sheet (shadow + rounded corners), a grey gap (`bg-muted/30`, matches the surrounding backdrop), top edge of the next sheet, and a muted right-aligned label **„Pagina N (ghidaj)"** for the page that starts below.
- Page 1 gets a matching label via a widget at position 0 (uniform mechanism, no React state plumbing); rendered only when total pages > 1.
- `contenteditable=false`, `data-pagination-guide`, stable decoration keys (`pg-<n>`) to minimize DOM churn; `side: -1`.

## Files

- NEW `src/components/contracts/document-editor/paginationGuide.ts` — extension + plugin + exported pure `computePageBreaks`.
- NEW `src/components/contracts/document-editor/__tests__/paginationGuide.test.ts` — unit tests for `computePageBreaks` (no DOM): empty doc, exact fit, overflow, forced break, oversized block, label counts.
- EDIT `DocumentEditor.tsx` + `DocumentTemplateEditPage.tsx` — `extensions: [...buildEditorExtensions(), PaginationGuide]`.

## Testing / verification

1. Vitest: pure-function cases above; suite stays green.
2. Browser (localhost, Brave DevTools): cvc_cadru (~5 pages) shows numbered gaps; typing above a gap reflows it; explicit „Pagină nouă" creates an immediate gap; editing works below every gap; read-only generated doc still shows gaps; `editor.getHTML()` contains zero `data-pagination-guide`.
3. PDF regression: regenerate a frozen doc PDF → byte-comparable layout (pagination guide must not affect body_html).

## Decision log (autonomous, user away)

User granted full autonomy and requested max effort + workflow + Perplexity research (done; Grok unavailable — no access). Merge to main stays gated on the user's return, per standing rule.
