# Plan — antet/footer în editor + semnături 2 coloane + buton previzualizare (2026-06-13)

Cerere user (confirmată): (1) bloc de semnături în 2 coloane — vânzător stânga, cumpărător dreapta — cu **data deasupra câmpului de semnătură al vânzătorului**, luată din data selectată la generare (`signed_date`, nu `today`); (2) iconiță (logo) în footer-ul PDF; (3) antet + footer vizibile **și în editor** (draft/generare); (4) **buton de previzualizare**.

Branch: `feat/editor-pagination` (continuă seria de îmbunătățiri editor). Merge gated pe user.

## Context tehnic verificat
- Antet/footer = „chrome" de PDF (`api/_pdf/utils/footer.ts` + `renderer.ts`), LIVE pe main. Apar doar în PDF, nu în editor — de-aici impresia că „lipsesc".
- `dealership_settings.logo_url` ține logo-ul; PDF-ul îl ia via `fetchContractData` → base64. Gold Test nu are logo → antetul cade pe text (numele firmei). Upload din **Setări → Branding**.
- Chip `contract.signed_date` EXISTĂ (documentVariablesContext.tsx:278) — rezolvă data selectată.
- `signatureAnchor` = nod bloc atom; randează `<div data-signature-anchor data-signer>`. Tailwind merge în editor, NU în PDF — PDF folosește CSS de print în `renderBodyHtmlDocument` (template-engine.ts) țintind `[data-signature-anchor]`.
- Toate cele 6 tipuri de contract au 2 anchor-e stivuite (oferta+anexa_spec via `specBlocks.ts`; cvcCadru/gdpr/pvr/cvcNational/testDrive direct). Toate au data pe `today`.
- Preview server există (`useServerPdfPreview` + „Previzualizare Rapidă") DAR pe ciornă printează etichete goale (body_html nefreeze-uit) → nevoie de preview CLIENT-side.
- Date dealer pe client: `useDocumentVariablesData(contract).dealership` (company_name, cui, reg_commerce, address, city, phone, email, website, iban, bank_name, logo_url). `CHROMELESS_DOCUMENT_TYPES={cvc_national}`.

## Felii

### Slice 1 — Bloc de semnături 2 coloane + signed_date (editor + PDF)
- `signatureAnchorNode.ts`: renderHTML → `inline-block w-[48%] align-top` + linie de semnătură (border-top) + label dedesubt. Două anchor-e consecutive = stânga/dreapta. `data-signer` rămâne.
- `template-engine.ts` `renderBodyHtmlDocument`: CSS print pentru `[data-signature-anchor]` (inline-block, width 48%, border-top, padding, centrat) — paritate cu editorul în PDF.
- Reordonare bloc semnături + `today`→`signed_date` în: `specBlocks.ts` (oferta+anexa_spec), `cvcCadru.ts`, `gdpr.ts`, `pvr.ts`, `cvcNational.ts`, `testDrive.ts`. Ordine: VÂNZĂTOR/CUMPĂRĂTOR · {dealer}/{customer} · `Data: {signed_date}` (stânga) · [anchor dealer][anchor customer].
- Re-seed `scripts/seed-default-templates.ts` (global rows). Existing docs își păstrează copia.
- Verify: editor side-by-side, PDF side-by-side, data = cea selectată.

### Slice 2 — Logo în footer PDF
- `renderer.ts` `buildFooterTemplate`: logo mic centrat deasupra liniilor de identitate, când `logoBase64` există. `footer.ts` deja are `logoBase64` în chrome — îl pasez la footer.
- Verify: PDF cu logo (dealer cu logo) arată iconița sus + jos; fără logo → text, fără iconiță.

### Slice 3 — Chrome în editor (antet + footer vizibile la editare)
- `src/lib/documentChrome.ts` NOU: `buildDealershipFooterLines(dealership)` + `hasChrome(documentType)` (oglindesc serverul; comentariu cross-ref; api↔src nu se pot importa reciproc).
- `DocumentChromeBands.tsx` NOU: bandă antet (logo `<img>` din logo_url, fallback nume firmă) + bandă footer (liniile de identitate), stilizate ca în PDF. Skip pt cvc_national.
- `DocumentEditor.tsx`: randez benzile în interiorul colii (sus/jos), din `sideData.dealership`. Compatibil cu ghidajul de paginare + watermark.
- Verify: editor arată antet+footer pe draft; cvc_national fără; dark mode ok.

### Slice 4 — Buton previzualizare (client-side, fidel pe ciornă)
- `DocumentPreviewDialog.tsx` NOU: modal A4 read-only = chrome (Slice 3) + conținutul live al editorului (chip-uri rezolvate, clonat din DOM-ul editorului, fără widget-urile de paginare). Funcționează pe draft ȘI generated.
- Buton „Previzualizare" în header-ul editorului (lângă „Marchează generat").
- Verify: pe ciornă arată valorile reale + antet/footer; print/scroll ok.

### Slice 5 — Gates + review
- typecheck + vitest + biome. Browser verify per slice. Workflow review adversarial pe diff. Push. NO merge (gated).

## Riscuri / decizii
- inline-block 48%+48%: generateHTML nu pune whitespace între blocuri → încap. Slack 4%.
- Schimbarea șabloanelor afectează DOAR documentele noi; cele existente păstrează body_json. Re-seed obligatoriu.
- Chrome client mirror al serverului — duplicare conștientă (constrângere api↔src), comentată.
