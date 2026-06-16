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

### Document insertion (editor)
- New Tiptap node **`dealerSignature`** (atom, block) with attr `mode: 'image'|'typed'|'drawn'` (+ optional inline `text`/`dataUrl` for a per-document one-off). Renders the resolved signature inline (image `<img>` / styled text) in the editor + PDF.
- Replace the seller-side `signatureAnchor` in `anexaSpec.ts` with the „Adaugă semnătură" affordance: an inline button (when empty) that opens a picker → 3 modes:
  - Imagine din setări → inserts `dealerSignature{mode:'image'}` resolving `signature_url`.
  - Scris → inline text entry (or use the saved typed default).
  - Desenat → opens the canvas dialog; insert the drawing (and optionally save to settings).
- Resolution: `documentVariablesContext` / `fetchContractData` resolve `dealerSignature` from `dealership_settings` (base64 for PDF). Extend the existing `signature_base64` fetch to cover typed/drawn.

### Buyer
Name only (current). The buyer's Documenso e-sign anchor handling stays a **separate decision** — see open questions (do we keep a customer e-sign anchor elsewhere, or does the buyer sign on paper?).

### PDF rendering
`api/_pdf` — render `dealerSignature` at its node position: image/drawn → `<img src="data:image/png;base64,…">`; typed → styled `<span>` with the chosen font embedded. Reuse `signature_base64` fetch, extend for the 3 variants.

## Phasing (recommended)
- **Phase 1 — Imagine din setări** (lowest risk, closes the dead-code gap): render the uploaded `signature_url` in the document under the seller + Settings preview. Verifiable end-to-end.
- **Phase 2 — Scris**: typed signature + font picker + settings default.
- **Phase 3 — Desenat**: canvas component + save-to-bucket + insertion.

## Open questions for the user (resolve before/within build)
1. **Typed font(s)**: which handwriting font(s) to bundle? (License-safe, e.g. „Dancing Script", „Caveat".)
2. **Per-document vs dealership default**: is the inline signature always the dealership default, or can the dealer pick/override per document?
3. **Buyer + Documenso**: does adding an inline DEALER signature replace the dealer's Documenso e-sign anchor? And does the buyer still e-sign via Documenso (needs a customer anchor somewhere) or is „name only" final?
4. **Where the button lives**: inline under the name (in the document body) vs a toolbar action. The request says „sub numele" → inline; confirm.
5. **Other documents**: same seller-signature affordance on Ofertă / Contract cadru / PVR, or Anexă only for now?

## Touch list (when approved)
- Migration: `dealership_settings` signature columns.
- `types.ts` (dealership_settings Row/Insert/Update).
- `BrandingTab.tsx` + new `SignaturePanel.tsx` + `SignatureCanvas.tsx`.
- `useDealershipSettings.ts` (new fields).
- New `dealerSignatureNode.ts` + `editorExtensions.ts` registration + picker (extend `SignaturePicker.tsx`).
- `anexaSpec.ts` (replace seller `signatureAnchor` with the signature affordance).
- `documentVariablesContext.tsx` + `api/_pdf/data/fetchContractData.ts` + renderer (resolve + render).
- Re-seed templates.
