# Plan — editor pagination guide (2026-06-12)

Spec: `docs/superpowers/specs/2026-06-12-editor-pagination-guide-design.md` (panel-reviewed: 3-lens workflow `wf_a6343537-be6`, all critical/important findings folded in). Branch `feat/editor-pagination`. Merge to main GATED on user confirmation.

- [ ] **T1** `src/components/contracts/document-editor/paginationGuide.ts` — `computePageBreaks` (pure) + `PaginationGuide` Tiptap extension (plugin state = child indices + total; apply() rebuild-with-clamp on docChanged; PluginView debounced measure via doc.eq gate; ResizeObserver width-gated; fonts.ready; full destroy teardown; meta dispatch with preventUpdate+addToHistory:false) + gap-widget DOM builder (sheet edges, opaque color-mix gap, „Pagina N din T · orientativ" label, pointer-events none/label auto). Export `paginationPluginKey`.
- [ ] **T2** Unit tests `__tests__/paginationGuide.test.ts`: pure-fn cases (incl. forced-break-overflow, consecutive breaks, oversized exact-multiple, margin-collapse gaps) + jsdom editor purity test (meta dispatch → getJSON/getHTML clean; setContent shrink → no throw).
- [ ] **T3** `pageBreakNode.ts`: add `page-break-pill` class. `DocumentEditor.tsx`: append PaginationGuide to extensions; paper `px-[15mm]`; ProseMirror min-h → 245mm-equivalent; page-1 absolute badge (PluginKey read on `transaction` event); pill-hide `:has` rule; watermark sticky.
- [ ] **T4** `DocumentTemplateEditPage.tsx`: same extension + padding + badge.
- [ ] **T5** Mechanical separate commit: `setEditable(!readOnly, false)`.
- [ ] **T6** Gates: typecheck, full vitest, biome. Browser verification per spec list (incl. freeze survival, tab-switch teardown, dark mode). Adversarial review workflow on the diff. Push branch. NO merge.
