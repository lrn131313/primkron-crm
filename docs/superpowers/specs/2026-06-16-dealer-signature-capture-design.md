# Dealer signature capture — design (2026-06-16)

Status: **DESIGN — awaiting user approval before implementation.** Author drafted decisions autonomously (user delegated: „decide tu"). Review the open questions at the end before building.

## Goal
Under the **seller (VÂNZĂTOR)** name in a document, an **„Adaugă semnătură"** button offering 3 modes:
1. **Imagine din setări** — insert the signature image the dealer uploaded in Settings.
2. **Scris (typed)** — type the signature; rendered in a signature-style font.
3. **Desenat (drawn)** — draw on a canvas, with the option to **save** that drawing for reuse.

Settings must let the dealer **configure/preview all 3** signature types. Buyer (CUMPĂRĂTOR) = **name only** for now.

## Current state (audit 2026-06-16, see [[project-document-fidelity-audit-2026-06-16]])
- `dealership_settings.signature_url` — an uploaded signature image already exists (Settings → Branding, private bucket `dealership_signatures`), BUT it is **dead code**: `fetchContractData` fetches it as `signature_base64`, yet **no template renders it**.
- `signatureAnchor` Tiptap node = a **Documenso e-sign field** placeholder (amber box), placed on the last PDF page for the e-signing flow. NOT an inline rendered signature.
- **No typed or drawn** signature capability exists (no canvas, no signature-pad lib).

## Design

### Storage (migration)
Extend `dealership_settings` (the dealer's reusable signatures):
- keep `signature_url` (uploaded image — mode 1).
- add `signature_typed_text TEXT` + `signature_typed_font TEXT` (mode 2, saved default).
- add `signature_drawn_url TEXT` (mode 3, saved drawing → PNG in `dealership_signatures` bucket).
- add `signature_default_mode TEXT CHECK (image|typed|drawn)` — which one the „imagine din setări" quick-insert uses.

Drawn signatures upload to the existing private `dealership_signatures` bucket (same RLS as `signature_url`). Reuse `useUploadBrandingImage` / `useSignatureUrl` / `useDeleteBrandingImage` (`useDealershipSettings.ts`).

### Settings UI (`BrandingTab.tsx` → new `SignaturePanel.tsx`)
A „Semnături" section with 3 sub-panels, each previewable + savable:
- **Imagine**: existing upload dropzone (reuse).
- **Scris**: text input + a small font picker (3–4 cursive/handwriting web fonts bundled); live preview.
- **Desenat**: a `<SignatureCanvas>` (mouse+touch) with Clear / Save; saved PNG → bucket → `signature_drawn_url`.
- A „semnătură implicită" radio (image|typed|drawn) → `signature_default_mode`.

### Document insertion (editor) — REVISED per user 2026-06-16 (#4, #5)
- **Placement (#4)**: the dealer signature renders ONLY under the **VÂNZĂTOR** name, in the LEFT column (where the user circled green) — NOT a full-width band. So the seller-side affordance sits directly beneath `dealership.company_name` in the left half of the parties row.
- **Picker (#5)**: clicking the signature affordance must NOT show „Semnătură Dealer / Semnătură Client". It shows the **3 capture options directly**: Text · Draw · Imagine (din setări). If a type isn't configured in Settings yet, show a „configurează în Setări" prompt/link instead. **The signature TYPE/content is editable ONLY from Settings** — in the document you only PLACE the configured signature, you don't edit its content.
- **Drag-and-drop resizeable (#5)**: once placed, the signature is a **free-positioned, resizeable widget over the page — exactly like a PDF e-sign tool** (drag to move, corner handles to resize). This is an ARCHITECTURE SHIFT from an inline Tiptap text node to a **positioned overlay layer** on the A4 sheet: the node stores `{ x, y, width, height, mode }` (page-relative) and renders absolutely-positioned; the PDF renderer places it at the same coords/size. (Consider a dedicated „signature layer" over the editor sheet rather than inline flow content.)
- Resolution: `documentVariablesContext` / `fetchContractData` resolve the placed signature from `dealership_settings` (base64 for PDF) by `mode`. Extend the existing `signature_base64` fetch to cover typed/drawn.

### Buyer
Name only (current). Buyer Documenso e-sign anchor handling = separate decision (open Q3). The new picker has NO „client" option — only the dealer places a signature here.

### PDF rendering
`api/_pdf` — render `dealerSignature` at its node position: image/drawn → `<img src="data:image/png;base64,…">`; typed → styled `<span>` with the chosen font embedded. Reuse `signature_base64` fetch, extend for the 3 variants.

## Phasing (recommended)
- **Phase 1 — Imagine din setări** (lowest risk, closes the dead-code gap): render the uploaded `signature_url` in the document under the seller + Settings preview. Verifiable end-to-end.
- **Phase 2 — Scris**: typed signature + font picker + settings default.
- **Phase 3 — Desenat**: canvas component + save-to-bucket + insertion.

## Open questions for the user
RESOLVED 2026-06-16:
- ~~Q2 per-doc vs default~~ → signature CONTENT is configured ONLY in Settings; in the document you place it + set position/size (drag-drop resizeable). Mode can be picked per placement (text/draw/image among those configured).
- ~~Q4 button placement~~ → under the VÂNZĂTOR name, left column; placed signature is a drag-drop resizeable overlay (PDF-sign style).

RESOLVED 2026-06-17 (author recommendation, autonomous run — confirm on return):
1. ~~Typed font(s)~~ → bundle **Dancing Script** (primary) + **Caveat** (alternative), both OFL (free commercial use + PDF-embeddable, confirmed via Perplexity). Sacramento optional 3rd. Self-host the woff2 (don't depend on Google CDN at PDF render time) so headless Chrome embeds them deterministically.
3. ~~Buyer + Documenso~~ → **recommendation:** the inline dealer signature is the dealer PRE-SIGNING their half on the generated PDF; it does NOT replace/remove the Documenso flow. Buyer stays **name-only inline** (as requested); the buyer's e-signature path (existing Documenso customer anchor vs paper) is unchanged by this feature. So: no Documenso dealer field is added/removed here. NEEDS CONFIRM.
5. ~~Other documents~~ → **Anexă only first** (the doc the user circled). Ofertă / cvc_cadru / PVR = follow-up once the Anexă pattern is proven.
~~6. Drag-drop layer scope~~ → RESOLVED 2026-06-16: **full PDF-sign-style placement** — move + resize anywhere on the page. Store page-relative x/y/w/h + a positioning layer over the sheet + matching PDF coords. (Bigger build, confirmed.)

## Touch list (when approved)
- Migration: `dealership_settings` signature columns.
- `types.ts` (dealership_settings Row/Insert/Update).
- `BrandingTab.tsx` + new `SignaturePanel.tsx` + `SignatureCanvas.tsx`.
- `useDealershipSettings.ts` (new fields).
- New `dealerSignatureNode.ts` + `editorExtensions.ts` registration + picker (extend `SignaturePicker.tsx`).
- `anexaSpec.ts` (replace seller `signatureAnchor` with the signature affordance).
- `documentVariablesContext.tsx` + `api/_pdf/data/fetchContractData.ts` + renderer (resolve + render).
- Re-seed templates.

---

## Update 2026-06-17 — research-grounded architecture + build readiness (autonomous run)

Researched the build (Perplexity, web-grounded). Findings + the concrete plan below. **This is where the autonomous run stopped on #5: the design is complete and ready, but the architecture-heavy, visually-dependent build is gated on your review (you asked for a „design dedicat") — see „Why paused" at the end.**

### Research findings
- **Drawn mode**: `signature_pad` (szimek) is the battle-tested core (mouse+touch, `toDataURL('image/png')`, `clear()`, `isEmpty()`). React wrappers (`react-signature-canvas`) have shakier maintenance. **Decision pending your nod (NEW PROD DEPENDENCY — ask-first per CLAUDE.md):** either add `signature_pad` (~best quality, ~5KB) OR hand-roll a ~50-line pointer-events canvas (no new dep, no bezier smoothing). Recommend `signature_pad`.
- **Typed mode fonts**: Dancing Script + Caveat, OFL, self-hosted woff2 (see resolved Q1).
- **Overlay (the „PDF-sign" part)**: custom Tiptap **NodeView** storing position as **percentages of the page content box** (`xPct,yPct,wPct,hPct`) — NOT absolute px — so the editor→Puppeteer transform stays faithful. Drag to move + corner handles to resize; commit attrs to the doc on interaction-END (one transaction) so undo/redo + collab stay clean. PDF renderer reads the % and absolutely-positions the signature on the matching `@page`.
- **PDF fidelity**: keep the editor A4 sheet at a known CSS width; Puppeteer uses the same `@page { size: A4 }` + `preferCSSPageSize`; % coords convert to the PDF box identically.

### ⚠️ Interaction with the paginated editor (shipped 2026-06-14)
The editor now paginates into discrete A4 sheets. The overlay node must be **page-relative** (which page + % within that page's content box), not document-relative. This is the single biggest integration risk and the main reason the overlay build needs visual verification.

### Recommended phasing (revised)
- **Phase 0 — foundation (safe, reversible, architecture-independent):** migration adds signature columns to `dealership_settings` + `types.ts`. Needed by every later phase.
- **Phase 1 — Settings configuration UI:** `SignaturePanel` to configure all 3 modes (image upload [exists], typed text + font picker + preview, drawn canvas + save→bucket) + default-mode radio. Verifiable on the (light) Settings page.
- **Phase 2 — document placement (overlay):** the Tiptap NodeView + drag/resize + picker (Text/Draw/Imagine) under the VÂNZĂTOR name; replace the seller `signatureAnchor` in `anexaSpec.ts`. **Visually-dependent.**
- **Phase 3 — PDF render parity:** `fetchContractData` + renderer place the signature at the stored % coords; embed the fonts. **Visually-dependent (pixel parity editor↔PDF).**

### Why paused here (not blind-built)
1. **You asked for a „design dedicat"** — this feature, unlike #1/#2/#3, you explicitly wanted designed-then-reviewed. This doc is that design.
2. **New production dependency** (`signature_pad`) — CLAUDE.md says ask before dependency additions.
3. **Visual verification required** — overlay placement + editor↔PDF pixel parity must be eyeballed; the `brave-devtools` MCP is unreliable on the heavy editor page (timed out repeatedly this session), so I can't self-verify Phases 2-3 to the project's „zero console errors + visual" Done bar.
4. **One product confirm** — the buyer/Documenso recommendation (Q3).

**To start the build on your return:** confirm (a) `signature_pad` vs hand-rolled canvas, (b) the Q3 buyer/Documenso recommendation, (c) Anexă-only first. Then Phase 0+1 (foundation + Settings) ship immediately (verifiable headless); Phases 2-3 ship with your visual sign-off.
