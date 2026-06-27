# Dealer Signature as a Free-Floating Object — Final Implementation Spec

## 1. Overview & Goals

Replace the fixed in-flow dealer-signature placeholder and the amber `✍ Semnătură` anchor lines with a **single free object**: one signature the dealer can drag, resize (with aspect lock), and rotate to **any X/Y position on the page surface**, on **any document type** (oferta, cvc_cadru, anexa_spec, gdpr, pvr, cvc_national, test_drive), rendered WYSIWYG in the editor and stamped pixel-faithfully into the PDF with `pdf-lib` after Chromium render. In the same pass we **align the buyer-name block** to the dealer's 2-column layout (Change 1) and **remove the signature-anchor lines** (Change 2). Documenso is **dropped, but sequenced strictly after** the new flow is live and validated (§8). Customer signing goes paper/manual in the interim; a **future in-platform link-signing flow** (customer signs remotely inside our own app, no third party) is the planned successor and is explicitly out of scope here.

## 2. Architecture & the Anchoring Decision

Two layout engines are involved and they will **never** agree pixel-for-pixel: the editor's *virtual* pagination (`paginationGuide.ts`, `offsetHeight`-estimated, labelled "orientativ") and Chromium's real paged-media layout (`renderer.ts`, `page.pdf`). The adversarial reflow analysis is decisive: **an absolute editor-estimated `pageIndex` cannot be trusted** — on the first multi-page contract with a table it is already wrong, and on reflow it silently drops or relocates a legal signature. We therefore split the problem into a *fragile discrete* coordinate (which page) and a *robust continuous* one (where on the page), and resolve each:

**Chosen anchoring model (V1):**
1. **Coordinate base — full PHYSICAL A4 page, one shared transform.** `xPct / yPct / widthPct` are fractions of the **full 595.28 × 841.89 pt / 210 × 297 mm sheet**, top-left origin — **not** the 245 mm content box. This is the only base that reaches the footer (where signatures sit) and lets the image overlap chrome. The 245 mm-content-box model from one design is **discarded**. The same `%↔pt` math lives in **one module** imported by both the editor commit path and the stamper — there is no second copy.
2. **Page binding — last page, resolved server-side.** The page is **never stored**; the stamper binds to `getPageCount() - 1`. Both engines disagree on *how many* pages exist but **cannot** disagree on *which is last*. Dealer signatures live in the closing block on the final page, so this removes the page-mismatch class of bugs entirely. The editor's stored `pageIndex` is **UI-only** (which guide-page to draw the overlay on) and is ignored by the PDF.
3. **WYSIWYG synergy.** The editor renders its single chrome **footer band via `mt-auto` at the bottom of the sheet — i.e. on the last virtual page** — exactly where Chromium paints the last-page footer. So last-page binding is WYSIWYG-correct for the footer for free; the F3 "footer un-previewable" objection evaporates because the one footer the editor draws *is* the last page's footer.
4. **Page-box, not content-relative.** The overlay positions the signature against a **fixed-height last-page frame** (full 297 mm), independent of how full the page is. Editing text above changes content height; the page box is always 297 mm, so a signature at `yPct≈85` stays put across reflow in both editor and PDF.
5. **Out-of-range = hard error, never silent.** If a resolved page ever exceeds `pageCount` (unreachable under last-page binding, but guarded), the stamper **throws** and the UI surfaces "Reașază semnătura — pagina nu mai există." Silent clamp and silent skip are both forbidden on a legal artifact.

Stamping happens in `pdf-lib` **after** `renderHtmlToPdf()` returns and **before** both the preview return and the storage upload, so previews and stored PDFs are byte-identical. Chromium never lays out the signature, so its "PDF parity is fragile" failure mode never enters the picture.

## 3. Tiptap Node Schema (final)

Extend the existing `dealerSignature` node (`group:'block', atom:true, selectable:true`) — flip `draggable:false` (our overlay owns dragging, not ProseMirror) and add geometry attrs. All `%` are of the **full physical A4 page**, top-left origin.

```ts
export type DealerSignatureMode = 'default' | 'image' | 'typed' | 'drawn';

interface DealerSignatureAttrs {
  id: string;          // crypto.randomUUID() — stable identity for selection + moveable target across re-renders
  mode: DealerSignatureMode;
  xPct: number;        // 0..100  LEFT edge,  % of full page width  (210mm)
  yPct: number;        // 0..100  TOP edge,   % of full page height (297mm)
  widthPct: number;    // 5..80   width,      % of full page width
  heightPct: number;   // height, % of full page height — editor render only; PDF derives h from image aspect (kept equal, see §5)
  rotationDeg: number; // CSS clockwise-positive degrees
  lockAspect: boolean; // true for image/drawn (intrinsic ratio); false for typed (free box, rasterized to box at save)
}
```

`parseHTML`/`renderHTML` round-trip every attr as `data-*` so both `getJSON()` → `body_json` and `getHTML()` → `body_html` persist with zero sync code, and undo/redo come free as ProseMirror transactions. `pageIndex` is **not** an attr — page is resolved at stamp time. The NodeView renders a **zero-height in-flow anchor** (so `measureBlocks()` ignores it and pagination is unaffected) and `createPortal`s the visible signature into the overlay layer.

## 4. Editor Manipulation Layer

**Library:** `react-moveable` — the only candidate shipping drag + resize + **rotate-with-handles** + bounds + snapping as one controlled component, matching a portaled absolute target. `@dnd-kit` (already present) is drag-only; `react-rnd`/`interact.js` have no rotation. Configure it to emit **width/height on resize (never `transform: scale()`)** and report **un-rotated** `left/top/width/height` for commits (never `getBoundingClientRect` on a rotated node — that returns the inflated AABB).

> **Needs user approval to add dependency: `react-moveable`@~45–60 KB gzip.** If declined, fall back to a from-scratch `useTransformHandles(targetRef, {value, onChange})` hook (8 resize handles + 1 rotate handle + × button, pointer-capture, rotation-aware resize, aspect lock, keyboard nudge) — estimate **+1.5–2 days**; build it as one isolated hook so it swaps for the lib later without touching the node or geometry layers.

**Component breakdown (`src/components/contracts/document-editor/`):**
- **`dealerSignatureNode.ts`** (extend) — new attrs (§3); `draggable:false`; commands `insertDealerSignature(mode)` (append at doc end, default placement on the last guide-page, `id = crypto.randomUUID()`), `updateDealerSignaturePlacement(id, patch)`, `removeDealerSignature(id)`; keymap for `Delete`/`Backspace` (the visual is portaled out of the ProseMirror DOM) + arrow nudges, active only when a `dealerSignature` NodeSelection is set.
- **`DealerSignatureNodeView.tsx`** (rewrite) — zero-height anchor + `createPortal` of the visual into the overlay; reads px from geometry context; mounts the manipulator when `selectedId === attrs.id`. Reuses the existing 3-mode content resolution from `DealerSignatureView.tsx`.
- **`SignatureOverlayLayer.tsx`** (new) — absolute portal target (`inset:0; pointer-events:none; z-index:20`) + context provider for `geometry`, `selectedId`, `setSelectedId`.
- **`useLastPageGeometry.ts`** (new) — measures the **last-page frame** `{leftPx, topPx, widthPx, heightPx}`: `left/width` from the sheet's full-width box, `top` from the bottom of the last `[data-pagination-guide]` gap (or sheet top if single page), `height` = measured 297 mm box. **Measure both axes** (no constant `924.5px` for the y-span) so a future fit-to-width `scale()` stays axis-consistent (F8). Recompute on editor `'transaction'` (rAF-debounced), `ResizeObserver`, and `paginationGuide.requestMeasure`.
- **`SignatureManipulator.tsx`** (new) — wraps `react-moveable` (`draggable resizable rotatable`, `keepRatio={lockAspect}`, bounds = last-page frame, optional `snappable`) or the scratch hook; renders the × button; updates **local CSS transform only** during gesture (60 fps), commits **one** `updateDealerSignaturePlacement` transaction on gesture **end**.
- **`SignaturePicker.tsx`** (minor) — calls `insertDealerSignature(mode)`; the node positions itself.

## 5. PDF Parity Algorithm

**Integration point:** `api/generate-pdf.ts`, immediately after `renderHtmlToPdf()` + the `< 1024`-byte guard (line ~109), before the preview return (~112) and the upload (~125), gated on `entityType === 'contract'`. Placements are extracted by walking `contract.body_json` inside `fetchContractData` (same pattern as `countSignatureAnchors` in `api/_lib/signatureAnchors.ts:40`), one `FloatingSignaturePlacement` per node carrying `{ xPct, yPct, widthPct, rotationDeg, mode }`. Image bytes come from the already-resolved `DealerSignatureConfig` — **zero extra I/O**. New module: `api/_lib/floatingSignatures.ts`.

**The shared `%→pt` transform** (full physical page, top-left → pdf-lib bottom-left, center-origin rotation):

```
W, H   = page.getSize()                    // 595.28 × 841.89 (A4), read per page — never hardcoded
w      = (widthPct / 100) * W
h      = w * (img.height / img.width)      // aspect-locked — see height model below

cx     = (xPct / 100) * W + w / 2          // visual centre X (pdf y-up)
cy     = H - (yPct / 100) * H - h / 2      // visual centre Y (pdf y-up)

α      = -rotationDeg * π / 180            // CSS clockwise → pdf-lib CCW (negate)
x      = cx - (0.5*w*cos α - 0.5*h*sin α)
y      = cy - (0.5*w*sin α + 0.5*h*cos α)

page.drawImage(img, { x, y, width: w, height: h, rotate: degrees(-rotationDeg) })
```

**Rotation-origin handling:** pdf-lib rotates about the `(x,y)` bottom-left anchor; CSS `transform-origin` is the element **center**. The `cx/cy ± half-box` terms invert pdf-lib's pivot so the image **center** lands on the visual center — reproducing CSS center rotation. At `rotationDeg=0` this collapses to the plain y-flip `x=(xPct/100)·W, y=H−(yPct/100)·H−h`. This formula is verified algebraically correct in the parity review — **do not "fix" it.**

**Height model (resolves F2 decisively):** the PDF **always derives `h = w·(img.height/img.width)`** and never independently consumes `heightPct`. The editor guarantees the *source image's aspect equals the on-screen box aspect* for every mode — intrinsic ratio + `lockAspect:true` for `image`/`drawn`; box-sized rasterization for `typed` (below). Because the two are kept equal, derive-from-aspect and the stored box agree by construction — no editor↔PDF distortion, and rotation (which pivots on `h`) follows correctly.

**Typed-mode rasterization:** the **browser rasterizes the typed signature to a PNG at the exact box `w×h` (× 2–3 DPR), at save/generate time**, stored alongside the drawn variant (`signature_typed_png_url` / `typedPngBase64`). The renderer runs Puppeteer with **JS disabled** and sits at the 30 s / 2 GB Sparticuz budget edge, so a second render pass or `node-canvas` is rejected; the browser already has Dancing Script/Caveat loaded, making the snapshot pixel-faithful to the preview. Rasterizing **per-placement at save, sized to the current box** makes the PNG aspect equal the box aspect, collapsing F2 to a no-op for typed and letting all three modes stamp through one uniform image path.

**Image embedding:** **PNG with alpha everywhere.** JPG has no alpha → an opaque white box covers contract text (F12). Normalize all three modes to PNG at upload (mandatory, not "recommended"); in the stamper, `data:image/png` → `embedPng`, reuse the `data:image/` trust guard from `template-engine.ts:80`, and treat `embedJpg` as logged best-effort only. **Embed each distinct image once** (cache by content key; pdf-lib makes a new XObject per `embed*` call), `drawImage` many.

**Missing / out-of-range handling:**
- Missing / unsupported / un-embeddable image for a placement → **skip + `console.error`(contract id + index), continue** (never abort the whole PDF for one bad placement).
- `pageIndex` out of range — **unreachable** under last-page binding (`getPageCount()-1` always valid for a non-empty PDF), but if a future interior-page mode resolves a page `>= pageCount` → **throw and fail generation** with a Romanian "reașază semnătura" message. Never silent clamp, never silent skip.
- Empty placements or no resolved signature config → **fast no-op**, return the original buffer (skip the load/save round-trip).

In-flow `fillDealerSignature` injection is retired **for floating nodes** (they print empty/zero-height); the floating stamp is the only path. `convertToPdfA` is untouched (webhook-only) — stamped images are normal page content, PDF/A-2b-legal.

## 6. Implementation Slices (ordered, each independently shippable)

**Slice 1 — Editor free-floating signature object (the visible Image #8 win).** Extend `dealerSignatureNode` with the §3 attrs; rewrite the NodeView to zero-height anchor + portal; build `SignatureOverlayLayer`, `useLastPageGeometry`, `SignatureManipulator` (react-moveable or scratch); commit one transaction per gesture; `SignaturePicker` inserts at a default last-page placement. No PDF changes yet. *verify:* insert a signature, drag/resize/rotate it, `Esc`/click-away deselects, `Delete` removes it, reload the contract → position/size/rotation persist via `body_json`.

**Slice 2 — PDF parity stamping.** New `api/_lib/floatingSignatures.ts` (shared `%↔pt` transform, last-page binding, PNG-only embed + cache, throw-on-out-of-range); extract placements in `fetchContractData`; wire `stampFloatingSignatures` into `generate-pdf.ts`; retire in-flow `fillDealerSignature` for floating nodes. *verify:* generate a PDF for a contract with a placed (rotated, resized) signature; overlay an editor screenshot on the PDF render — the image lands at the same physical spot, size, and angle (≤1 px drift) on the last page.

**Slice 3 — Typed-mode rasterization.** Client canvas rasterizes typed signatures to a box-sized PNG (× DPR) at save; resolve `typedPngBase64` in the config; stamp uniformly. *verify:* a typed signature renders identically in editor and PDF, including after free-aspect resize (PNG aspect matches the box).

**Slice 4 — Change 1: buyer-name 2-column alignment.** Align the buyer-name block to the dealer's 2-col layout across the affected default templates. **Reseed note: re-seed all 7 global default templates after the template edits.** *verify:* the buyer-name block renders 2-col-aligned in editor + PDF on a freshly-seeded contract of each affected type; `defaults.test.ts` green.

**Slice 5 — Change 2: remove the `✍ Semnătură` anchor lines.** Strip `signatureAnchor` blocks from the 6/7 templates that contain them (`specBlocks`, `gdpr`, `pvr`, `testDrive`, `cvcNational`, `cvcCadru`) **and run a `body_json` content migration over existing contracts** to remove the nodes (Tiptap silently drops unknown nodes on load → autosave would otherwise erase placeholders and alter printed layout — this is a content migration, not a code delete). **Keep the `signatureAnchorNode` definition + `editorExtensions` registration for now** (defensive parse of any un-migrated content); deregistration is sequenced in §8 Phase 5 alongside `submit-to-docuseal` removal so `signatureAnchors.ts` is not orphaned mid-flight. **Reseed note: re-seed all 7 global default templates.** *verify:* no template or existing contract shows anchor lines; editor opens without dropping content; `editorExtensions.test.ts` + `defaults.test.ts` green.

## 7. Risks & Mitigations

- **R1 — Coordinate-base mismatch (F1, catastrophic if unaddressed).** Two independent designs used content-box vs full-page bases → every signature drifts/rescales. *Mitigation:* single full-physical-page base, one shared `%↔pt` module imported by both sides; the 245 mm-content-box model is deleted, not reconciled.
- **R2 — Editor estimate ≠ Chromium page count (F5, reflow).** Absolute `pageIndex` lands signatures on the wrong page / drops them on shrink. *Mitigation:* never store the page; bind to `getPageCount()-1` server-side; out-of-range throws, never silent.
- **R3 — Footer/trailing-whitespace un-previewable on non-last pages (F3/F4).** *Mitigation:* V1 restricts to the **last page**, where the editor's single rendered footer band already lives — WYSIWYG holds; position against a fixed 297 mm page-box, not content fill.
- **R4 — Height/aspect drift (F2/F13).** *Mitigation:* PDF derives `h` from image aspect; editor keeps box aspect == image aspect (intrinsic+lock for image/drawn; box-sized raster at save for typed).
- **R5 — Rotated-element geometry inflation (F10) + scale leaking into committed CSS (F11).** *Mitigation:* commit from react-moveable's un-rotated `width/height/left/top` (never `getBoundingClientRect`); configure resize to emit width/height; assert the committed transform contains only `rotate(...)`.
- **R6 — JPG signature = white box over text (F12).** *Mitigation:* mandatory PNG-with-alpha normalization at upload; stamper rejects non-PNG.
- **R7 — `cvc_national` chromeless margin drift (F7).** *Mitigation:* the stamper reads real per-page `page.getSize()` (full physical page), never the 245 mm constant; full-page % is margin-agnostic.
- **R8 — Axis-mixing under future zoom (F8).** *Mitigation:* measure both axes of the last-page frame; no constant px for the y-span.
- **R9 — Removing `signatureAnchor` corrupts stored contracts (teardown F).** *Mitigation:* Slice 5 ships a `body_json` content migration before any node deregistration; the node definition is retained until §8 Phase 5.

## 8. Documenso Teardown Checklist (sequenced AFTER §6 is live & validated)

Two distinct `trimis` populations exist: **manual** (`docuseal_submission_id IS NULL`, recoverable via the paper path) and **e-sign** (`docuseal_submission_id NOT NULL`, **webhook-only** route to `signed` — hard-stranded by a naive delete). The DB trigger `block_direct_contract_signing_writes` (`20260509190000:77-81`) raises `42501` on manual `signed` of an e-sign contract, so deleting the webhook before draining + unlocking strands those deals (and their car + sale) permanently. Safe order:

- **Phase 0 — Stop creating e-sign contracts.** Disable the "Trimite la semnare electronică" menu item; optionally `submit-to-docuseal` → `410 Gone`. **Keep the droplet UP.**
- **Phase 1 — Drain in-flight (droplet + webhook UP).** Inventory: `SELECT … WHERE docuseal_submission_id IS NOT NULL AND status NOT IN ('signed','cancelled','reziliat')`; let live signers finish, cancel abandoned ones at Documenso, reset stuck `submitting` claims. **Proceed only when the query returns zero.**
- **Phase 2 — Unlock the trigger (safety valve).** New migration removing the `NEW.status='signed' AND OLD.docuseal_submission_id IS NOT NULL` branch so any `trimis` is markable `signed` via the paper path. **Semantic change → `gitnexus_impact` + review.** Keep `docuseal_*` columns.
- **Phase 3 — Remove the send path.** Delete the e-sign menu item, `useDocuSeal`/`useSendToDocuSeal` usage, `DocuSealLinkButton`, then `/api/submit-to-docuseal.ts`.
- **Phase 4 — Remove the receive path.** Delete `/api/docuseal-webhook.ts` (safe only after Phase 1 + 2). **PDF/A decision required:** it is the *only* PDF/A-2b producer (ANAF/HG 1080/2003 archival). Keep `pdfA.ts` + `pdf-a.yml` and wire `convertToPdfA` into `generate-pdf` unless legal signs off on interim non-PDF/A. **Do not delete by default.**
- **Phase 5 — Remove `signatureAnchor` node definition.** After Slice 5's content migration is complete, remove the node from `editorExtensions.ts` + `signatureAnchorNode.ts` + the now-orphaned `signatureAnchors.ts`.
- **Phase 6 — Monitoring + infra (this order).** Remove `documenso` from `monitorLinks.ts` + fix the 3 monitor tests + drop any uptime-monitor DB row → **then** decommission droplet `documenso-prod` (138.68.109.191) + clean `semneaza.primkron.ro` DNS → **then** remove `DOCUMENSO_*`/`DOCUSEAL_*` env vars (Vercel + `.env.local`) + `docs/infra/documenso/`.
- **Phase 7 — Schema cleanup (LAST).** Rewrite the trigger to drop all `docuseal_*` references, then drop `docuseal_template_id/submission_id/status/sent_at/completed_at`. **Keep `signed_pdf_path`/`original_pdf_path`** (generic PDF mirrors) and **keep the `trimis`/`signed` statuses** (sale-sync RPCs filter `IN ('generated','trimis','signed')`). Update `types.ts`, `useContracts` select, realtime subscription; delete legacy `src/lib/docuseal.ts`.

**Hard "do NOT":** decommission droplet / pull env vars before Phase 1+2; delete the webhook before the Phase 2 valve; delete `signatureAnchor` before the content migration; delete `pdfA.ts`/`pdf-a.yml` without legal sign-off; drop `docuseal_*` columns while the trigger still references them.

## 9. Open Decisions for the User

1. **Approve adding `react-moveable` (~45–60 KB gzip)?** If no, the from-scratch transform hook adds ~1.5–2 days.
2. **Page scope — last-page-only (recommended, decided for V1) vs arbitrary-page placement.** The reflow analysis makes interior-page placement genuinely risky (editor estimate ≠ Chromium layout) and the only correct mechanism (invisible marker + pdf.js page read) is heavy and blocked by the renderer's JS-disabled security posture. **Recommendation: decline interior-page placement**; bind to the last page where dealer signatures actually live. Confirm this is acceptable.
3. **Interim customer e-signing gap.** Dropping Documenso removes remote customer signing until the future in-platform link-signing ships; the only interim route to `signed` is manual "Marchează semnat". Confirm acceptable.
4. **PDF/A archival in the interim (§8 Phase 4).** Keep `convertToPdfA` (wire into `generate-pdf`) for ANAF compliance, or accept interim non-PDF/A? Needs a legal/compliance call, not an engineering one.
5. **PNG normalization at upload** for the `image` mode signature variant — confirm we make it mandatory (required to avoid the JPG white-box defect).
