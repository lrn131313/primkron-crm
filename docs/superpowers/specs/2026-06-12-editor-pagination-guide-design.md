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

`computePageBreaks(blocks: {height: number; gapAfter: number; forcesBreak: boolean}[], pageHeight: number): {breaks: {index: number; forced: boolean}[]; total: number}`

- Walk top-level blocks in order, accumulating `used` height. `height` = offsetHeight; `gapAfter(i) = max(marginBottom(i), marginTop(i+1))` — models CSS margin COLLAPSING (naive `+marginTop+marginBottom` over-counts ~1 paragraph of phantom height per dense page). Position-independent → idempotent.
- Block would overflow (`used > 0 && used + h > pageHeight`) → break BEFORE it (`{index: i}`), `used = h`.
- Explicit `pageBreak` node (`forcesBreak`) → break AFTER it (`{index: i+1, forced: true}`), `used = 0`. A pageBreak that ALSO overflows gets both: break before and after (the divider sits on a page alone — matches the PDF's `page-break-after` CSS).
- Consecutive pageBreak nodes → an empty guide page. Correct (matches print); asserted, not "fixed".
- Oversized block (`h > pageHeight`): break before it; advances the page counter by `ceil(h/pageHeight)`; `used = h − (ceil(h/pageHeight)−1)×pageHeight` (exact-multiple-safe: `used` becomes `pageHeight`, so any next block breaks — no `% == 0` spurious-state bug). The block is NOT split visually (guide semantics).
- `total` = 1 + breaks + oversized extra pages.

### Plugin state model & crash safety (panel CRITICAL fix)

- **Single canonical representation:** plugin state = `{breaks: {index, forced}[], total}` as TOP-LEVEL CHILD INDICES — never absolute positions, never a mapped DecorationSet. `apply()` rebuilds the DecorationSet from these indices against the CURRENT doc on every `tr.docChanged` transaction, **clamping every index to `doc.childCount`** — so a full-doc `setContent` (recovery dialog, freeze flow) or a large delete can never yield out-of-range widget positions (RangeError → editor white-screen). The same index list feeds the unchanged-skip equality check (no mapped-vs-fresh divergence).
- **Recompute trigger = `PluginView.update(view, prevState)` gated on `!prevState.doc.eq(view.state.doc)`**, debounced ~150ms — NOT the Tiptap `update` event: „Marchează generat" calls `setContent(frozen, {emitUpdate: false})` → `preventUpdate` meta suppresses the event, and frozen chip text changes wrapping, so an event-driven recompute would leave stale/missing gaps exactly after the legally-sensitive freeze step.
- Additional triggers: `ResizeObserver` on `view.dom` gated on WIDTH change (the collapsible sidebar reflows the column with zero `window` resize events); one recompute after `document.fonts.ready`.
- **Lifecycle:** all mutable state (debounce timer, observer, `destroyed` flag) lives in the per-instance PluginView closure (two mount surfaces — no module-level state). `destroy()` clears the timer, disconnects the observer, sets `destroyed`; every async continuation checks the flag before touching `view` (Radix tab switch destroys the editor within the debounce window — would otherwise throw into the e2e `assertNoFatalErrors`).
- Measurement iterates `doc.forEach + view.nodeDOM(offset)` (never returns our widgets; no skip-clause needed). Widget heights are excluded from inputs by construction → fixpoint after one pass.
- Decoration dispatch: `tr.setMeta(pluginKey, state).setMeta('preventUpdate', true).setMeta('addToHistory', false)` — meta-only, `docChanged=false`, so it can never trigger the autosave/localStorage shadow or a version bump, and never pollutes undo history.

### Visuals (panel CRITICAL fix — gaps must read as BETWEEN sheets)

- Widget bleeds across the paper padding (`-mx` equal to the paper's horizontal padding) and carries the sheet chrome itself: bottom edge of the finished sheet (white strip, rounded bottom corners, downward shadow) → opaque desk-colored gap → top edge of the next sheet (white strip, rounded top corners). The paper container keeps `bg-white rounded-sm shadow-sm` (its corners belong to page 1 top / last page bottom).
- Gap color must be OPAQUE and dark-mode-correct: `color-mix(in srgb, hsl(var(--muted)) 30%, hsl(var(--card)))` — a translucent `bg-muted/30` composites over the white sheet, not the dark backdrop, and collapses the illusion in dark mode.
- **Label: „Pagina N din T · orientativ"** (RO-natural; „ghidaj" is jargon), anchored to the top strip of the NEXT sheet (right-aligned), with `title="Delimitare orientativă a paginilor din PDF. Numerotarea nu apare pe contractul final."`. Forced breaks append „ · întrerupere manuală". Labels are spans/divs, never headings (e2e counts level-4 headings).
- **Page-1 label is NOT a flow widget** (a pos-0 widget breaks `[&_h1]:first:mt-0` → 24px layout jump at the 1→2 page transition). It renders as an absolutely-positioned badge on the sheet (React layer reads `{total}` from the plugin state via the exported PluginKey on the Tiptap `transaction` event). Shown always — „Pagina 1 din 1 · orientativ" answers the user's original page-count question even on short docs.
- `pointer-events: none` on the widget root (clicks fall through; ProseMirror `posAtCoords` places the caret at the nearest block boundary), re-enabled `auto` only on the label span for the tooltip. `contenteditable=false`, `data-pagination-guide`, stable keys `pg-<n>`, `side: -1`, `toDOM` as a function.
- **pageBreak pill collision:** the manual node's „Pagina nouă" pill stacked over the gap widget = two boundary metaphors. The pill gets a `page-break-pill` class; a `:has(+ [data-pagination-guide])` rule hides the pill (keeps the dashed line + selectability) when a gap immediately follows.

### Adjacent fixes in the same slice

- Paper padding `px-[15mm]` (was 20mm) on both surfaces — matches the PDF's 15mm side margins (180mm content width); the single largest controllable drift source. Vertical padding stays 20mm.
- `min-h-[260mm]` on the ProseMirror attrs → the px equivalent of the 245mm page constant (empty doc = exactly one guide page).
- Read-only watermark becomes viewport-sticky (`sticky top-[40vh] w-fit mx-auto` inside the existing absolute wrapper) — a single centered badge floats uselessly around page 3 of a 5-page signed contract.
- Separate mechanical commit: `editor.setEditable(!readOnly, false)` in DocumentEditor — the flag sync needs no `update` emission (today's safety relies incidentally on React effect ordering).

## Files

- NEW `src/components/contracts/document-editor/paginationGuide.ts` — extension + plugin + exported pure `computePageBreaks`.
- NEW `src/components/contracts/document-editor/__tests__/paginationGuide.test.ts` — unit tests for `computePageBreaks` (no DOM): empty doc, exact fit, overflow, forced break, oversized block, label counts.
- EDIT `DocumentEditor.tsx` + `DocumentTemplateEditPage.tsx` — `extensions: [...buildEditorExtensions(), PaginationGuide]`.

## Testing / verification

1. Vitest — pure function: empty doc, exact fit, overflow, forced break, forced break that itself overflows (break before AND after), consecutive forced breaks (empty page allowed), oversized block + exact-multiple edge, label/total counts, margin-collapse gap inputs.
2. Vitest — editor-level purity (jsdom): mount `new Editor({extensions: [...buildEditorExtensions(), PaginationGuide]})` with a multi-block doc, dispatch the plugin meta with synthetic breaks, then assert `getJSON()` deep-equals the input and `getHTML()` contains no `data-pagination-guide`/`orientativ`; then `setContent` to a SHORTER doc and assert no throw (clamping). Pins the zero-mutation constraint in CI.
3. Browser (localhost, Brave DevTools): cvc_cadru (~5 pages) shows numbered gaps with sheet edges; typing above a gap reflows it; „Pagină nouă" → immediate gap + pill hidden; editing works below every gap; caret at a break renders at the top of the next page; click in a gap lands the caret sensibly; drag-select across a gap; collapse/expand the sidebar → breaks recompute; **„Marchează generat" → gaps survive the freeze**; switch to Info tab immediately after mount → zero console errors; dark mode gap color; read-only watermark sticky.
4. PDF regression: regenerate a frozen doc PDF → unchanged (pagination must not affect body_html).

## Decision log (autonomous, user away)

User granted full autonomy and requested max effort + workflow + Perplexity research (done; Grok unavailable — no access). Merge to main stays gated on the user's return, per standing rule.
